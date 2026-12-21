package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
)

// Every panda list reads these columns as seen by the viewer ($1). A panda's privacy settings hide its status
// and its distance (coordinates too, or the app would work the distance out).
const pandaSelect = `
	SELECT u.id, u.is_bot, u.name, u.species, u.age, u.bio, u.interests,
		u.location, u.trait,
		CASE WHEN u.show_status THEN u.status_text END,
		CASE WHEN u.show_status THEN u.status_updated_at END,
		u.personality,
		CASE WHEN u.show_distance THEN ST_Y(u.coordinates::geometry) END,
		CASE WHEN u.show_distance THEN ST_X(u.coordinates::geometry) END,
		CASE
			WHEN NOT u.show_distance THEN NULL
			WHEN mine.coordinates IS NULL OR u.coordinates IS NULL THEN 0
			ELSE ST_Distance(mine.coordinates, u.coordinates) / 1000
		END,
		COALESCE(s.tier, 'free'),
		COALESCE(s.boost_active_until > now(), false)
	FROM users u
	CROSS JOIN users mine
	LEFT JOIN subscriptions s ON s.user_id = u.id
	WHERE mine.id = $1`

// Bots, and people who finished their profile.
const pandaComplete = `(
	u.is_bot
	OR (
		u.name IS NOT NULL
		AND u.species IS NOT NULL
		AND u.age IS NOT NULL
		AND u.bio IS NOT NULL
		AND cardinality(u.interests) BETWEEN 3 AND 5
		AND u.location IS NOT NULL
	)
)`

func (s *Server) scanPandas(ctx context.Context, rows pgx.Rows) ([]pandaResult, error) {
	defer rows.Close()
	pandas := make([]pandaResult, 0)
	for rows.Next() {
		var result pandaResult
		var isBot bool
		var tier string
		var lat, lng *float64
		var statusText *string
		var statusUpdatedAt *time.Time
		if err := rows.Scan(
			&result.ID,
			&isBot,
			&result.Name,
			&result.Species,
			&result.Age,
			&result.Bio,
			&result.Interests,
			&result.Location,
			&result.Trait,
			&statusText,
			&statusUpdatedAt,
			&result.Personality,
			&lat,
			&lng,
			&result.DistanceKm,
			&tier,
			&result.Boosted,
		); err != nil {
			return nil, err
		}
		result.Kind = "user"
		if isBot {
			result.Kind = "ai"
		}
		if tier != "free" {
			result.Tier = &tier
		}
		if lat != nil && lng != nil {
			result.Coords = &coordinates{Lat: *lat, Lng: *lng}
		}
		if statusText != nil && statusUpdatedAt != nil {
			result.Status = &pandaStatus{Text: *statusText, UpdatedAt: *statusUpdatedAt}
		}
		pandas = append(pandas, result)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	// After the rows are read: signing photo URLs runs more queries.
	for i := range pandas {
		pandas[i].Photos = []photo{}
		if err := s.loadPandaPhotos(ctx, pandas[i].ID, &pandas[i].Photos); err != nil {
			return nil, err
		}
	}
	return pandas, nil
}

// The profiles behind ids (matches, blocks), by id. An id without a finished profile is left out.
func (s *Server) loadPandasByID(ctx context.Context, viewerID string, ids []string) (map[string]pandaResult, error) {
	byID := make(map[string]pandaResult, len(ids))
	if len(ids) == 0 {
		return byID, nil
	}
	rows, err := s.db.Query(ctx, pandaSelect+` AND u.id = ANY($2) AND `+pandaComplete, viewerID, ids)
	if err != nil {
		return nil, err
	}
	pandas, err := s.scanPandas(ctx, rows)
	if err != nil {
		return nil, err
	}
	for _, panda := range pandas {
		byID[panda.ID] = panda
	}
	return byID, nil
}

type likesReceivedResult struct {
	Count  int           `json:"count"`
	Pandas []pandaResult `json:"pandas"`
}

// GET /me/likes-received: who liked me and is still waiting (no match, no block, I have not swiped them).
// The profiles go out only with "See who liked you" (Bamboo+, Premium) or a playing flute.
func (s *Server) getLikesReceived(w http.ResponseWriter, r *http.Request) {
	userID, email, err := identity(r)
	if err != nil {
		writeIdentityError(w, err)
		return
	}
	ctx := r.Context()
	if err := s.ensureUser(ctx, userID, email); err != nil {
		slog.Error("ensure account before likes received failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load who liked you.")
		return
	}
	var ids []string
	var canSeeWho bool
	if err := s.db.QueryRow(ctx, `
		SELECT
			ARRAY(
				SELECT sw.from_user_id FROM swipes sw
				WHERE sw.to_user_id = u.id
					AND sw.type IN ('like', 'superlike')
					AND sw.undone_at IS NULL
					AND NOT EXISTS (
						SELECT 1 FROM swipes mine
						WHERE mine.from_user_id = u.id AND mine.to_user_id = sw.from_user_id
							AND mine.undone_at IS NULL
					)
					AND NOT EXISTS (
						SELECT 1 FROM blocks b
						WHERE (b.blocker_user_id = u.id AND b.blocked_user_id = sw.from_user_id)
							OR (b.blocker_user_id = sw.from_user_id AND b.blocked_user_id = u.id)
					)
					AND NOT EXISTS (
						SELECT 1 FROM matches m
						WHERE m.status IN ('active', 'unmatched')
							AND m.user_low_id = LEAST(u.id, sw.from_user_id)
							AND m.user_high_id = GREATEST(u.id, sw.from_user_id)
					)
				ORDER BY sw.created_at DESC
			),
			`+canSeeWhoLikedSQL+`
		FROM users u WHERE u.id = $1
	`, userID).Scan(&ids, &canSeeWho); err != nil {
		slog.Error("load likes received failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load who liked you.")
		return
	}
	pandas, err := s.loadPandasByID(ctx, userID, ids)
	if err != nil {
		slog.Error("load liker profiles failed", "error", err)
		writeError(w, http.StatusInternalServerError, "Could not load who liked you.")
		return
	}
	result := likesReceivedResult{Pandas: []pandaResult{}}
	for _, id := range ids {
		panda, ok := pandas[id]
		if !ok {
			continue
		}
		result.Count++
		if canSeeWho {
			result.Pandas = append(result.Pandas, panda)
		}
	}
	writeJSON(w, http.StatusOK, result)
}
