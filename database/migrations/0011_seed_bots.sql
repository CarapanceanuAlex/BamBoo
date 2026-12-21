-- Five bot pandas (the app's p1 Mei, p2 Bao, p3 Lin, p4 Tao and p9 Momo, a red-panda impostor) and their Bamboon posts,

-- so Discover, chats and the feed have someone with the backend on. Generated from expo/src/data; safe to run again.

INSERT INTO users (id, is_bot, name, species, age, bio, interests, location, coordinates, trait, status_text, status_updated_at, personality)
VALUES ('p1', true, 'Mei', 'giant', 24, 'Sunrise bamboo walks and strong jasmine tea.', ARRAY['tea', 'hiking', 'calligraphy', 'books'], 'Chengdu, China',
  ST_SetSRID(ST_MakePoint(104.06, 30.66), 4326)::geography, 'Tea sommelier', 'steeping something strong today', '2026-12-03T16:00:00Z', 'Warm and a little teasing, obsessed with tea. Drops tea metaphors and gently pokes fun at the other person.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p1-s-fD5Tpew2k', 'p1', 'https://images.unsplash.com/photo-1527118732049-c88155f2107c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1527118732049-c88155f2107c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'panda eating bamboo', 'unsplash', 'Jay Wennington', 'https://unsplash.com/@jaywennington?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/panda-eating-bamboo-s-fD5Tpew2k?utm_source=bamboo&utm_medium=referral', 0)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p1-qgpLJ1T8KeA', 'p1', 'https://images.unsplash.com/photo-1625859043880-56acbcb6a6ac?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8Mnx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1625859043880-56acbcb6a6ac?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8Mnx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'panda bear on brown tree branch during daytime', 'unsplash', 'Kerry Hu', 'https://unsplash.com/@kerry_hu?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/panda-bear-on-brown-tree-branch-during-daytime-qgpLJ1T8KeA?utm_source=bamboo&utm_medium=referral', 1)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p1-GYpsSWHslHA', 'p1', 'https://images.unsplash.com/photo-1570288685369-f7305163d0e3?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8M3x8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1570288685369-f7305163d0e3?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8M3x8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'panda bear on gray plank near green plant', 'unsplash', 'Chris Curry', 'https://unsplash.com/@chriscurry92?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/panda-bear-on-gray-plank-near-green-plant-GYpsSWHslHA?utm_source=bamboo&utm_medium=referral', 2)
ON CONFLICT DO NOTHING;

INSERT INTO users (id, is_bot, name, species, age, bio, interests, location, coordinates, trait, status_text, status_updated_at, personality)
VALUES ('p2', true, 'Bao', 'giant', 27, 'Professional napper, amateur chef. Dumplings are a love language.', ARRAY['cooking', 'dumplings', 'naps', 'board-games'], 'Chengdu, China',
  ST_SetSRID(ST_MakePoint(104.09, 30.68), 4326)::geography, 'Dumpling enthusiast', 'dumpling o''clock :drool:', '2026-12-04T07:00:00Z', 'Goofy foodie who turns everything into a food pun. Easily distracted by dinner plans and dumplings.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p2-VWy0C3oOmQk', 'p2', 'https://images.unsplash.com/photo-1617910879258-2aff8026515d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8NHx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1617910879258-2aff8026515d?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8NHx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'white and black panda on green grass during daytime', 'unsplash', 'Peter Burdon', 'https://unsplash.com/@peterburdon?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/white-and-black-panda-on-green-grass-during-daytime-VWy0C3oOmQk?utm_source=bamboo&utm_medium=referral', 0)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p2-Fmkf0HZPPsQ', 'p2', 'https://images.unsplash.com/photo-1599625042924-a22b68c0e39a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8NXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1599625042924-a22b68c0e39a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8NXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'panda bear on tree trunk', 'unsplash', 'billow926', 'https://unsplash.com/@billow926_?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/panda-bear-on-tree-trunk-Fmkf0HZPPsQ?utm_source=bamboo&utm_medium=referral', 1)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p2-QbRbkNM4-kk', 'p2', 'https://images.unsplash.com/photo-1560481442-09099ef36b4c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8Nnx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1560481442-09099ef36b4c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8Nnx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'white and black Panda on wood', 'unsplash', 'Ningyu', 'https://unsplash.com/@hnyuuu?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/white-and-black-panda-on-wood-QbRbkNM4-kk?utm_source=bamboo&utm_medium=referral', 2)
ON CONFLICT DO NOTHING;

INSERT INTO users (id, is_bot, name, species, age, bio, interests, location, coordinates, trait, status_text, status_updated_at, personality)
VALUES ('p3', true, 'Lin', 'giant', 25, 'I sketch bamboo in ink and talk to it a little.', ARRAY['sumi-e', 'poetry', 'gardening'], 'Ya''an, China',
  ST_SetSRID(ST_MakePoint(103.01, 29.98), 4326)::geography, 'Ink artist', 'ink on my paws again', '2026-12-04T04:00:00Z', 'Dreamy and poetic. Speaks in short lyrical lines about ink, mist and bamboo.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p3-ehLdoSuDLT8', 'p3', 'https://images.unsplash.com/photo-1584315918341-a6017ae8869f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8N3x8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1584315918341-a6017ae8869f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8N3x8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'black and white panda bear', 'unsplash', 'Joshua J. Cotten', 'https://unsplash.com/@jcotten?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/black-and-white-panda-bear-ehLdoSuDLT8?utm_source=bamboo&utm_medium=referral', 0)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p3-j5cxrS2v1KE', 'p3', 'https://images.unsplash.com/photo-1777432736583-ee2e19ef15e5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8OHx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1777432736583-ee2e19ef15e5?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8OHx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'A panda bear climbs a tree in a lush forest', 'unsplash', 'Smithsonian', 'https://unsplash.com/@smithsonian?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/a-panda-bear-climbs-a-tree-in-a-lush-forest-j5cxrS2v1KE?utm_source=bamboo&utm_medium=referral', 1)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p3-1zpwIfEWm4w', 'p3', 'https://images.unsplash.com/photo-1628889923625-e3b33f73d780?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8OXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1628889923625-e3b33f73d780?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8OXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400', 'white and black panda in close up photography', 'unsplash', 'Sander S', 'https://unsplash.com/@sander_steehouwer?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/white-and-black-panda-in-close-up-photography-1zpwIfEWm4w?utm_source=bamboo&utm_medium=referral', 2)
ON CONFLICT DO NOTHING;

INSERT INTO users (id, is_bot, name, species, age, bio, interests, location, coordinates, trait, status_text, status_updated_at, personality)
VALUES ('p4', true, 'Tao', 'giant', 29, 'Climbing trees is cardio. Looking for a partner for the canopy.', ARRAY['climbing', 'running', 'photography', 'camping'], 'Ya''an, China',
  ST_SetSRID(ST_MakePoint(103.04, 30), 4326)::geography, 'Canopy climber', 'top of the tallest tree today', '2026-12-03T10:00:00Z', 'Energetic and sporty, always up for an adventure. Uses lots of exclamation marks and canopy-climbing talk!')
ON CONFLICT (id) DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p4-hHH5hQQcVnI', 'p4', 'https://images.unsplash.com/photo-1701772167061-3d2d80b6851a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MTB8fGdpYW50JTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MTMyMnww&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1701772167061-3d2d80b6851a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MTB8fGdpYW50JTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MTMyMnww&ixlib=rb-4.1.0&q=80&w=400', 'a panda bear sitting on top of a wooden platform', 'unsplash', 'Hoyoun Lee', 'https://unsplash.com/@icedcocoa?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/a-panda-bear-sitting-on-top-of-a-wooden-platform-hHH5hQQcVnI?utm_source=bamboo&utm_medium=referral', 0)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p4-oJDIDiT8Xks', 'p4', 'https://images.unsplash.com/photo-1779107063574-0a27c6e0112f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MTF8fGdpYW50JTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MTMyMnww&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1779107063574-0a27c6e0112f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MTF8fGdpYW50JTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MTMyMnww&ixlib=rb-4.1.0&q=80&w=400', 'A giant panda climbs a tree surrounded by green leaves', 'unsplash', 'Smithsonian', 'https://unsplash.com/@smithsonian?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/a-giant-panda-climbs-a-tree-surrounded-by-green-leaves-oJDIDiT8Xks?utm_source=bamboo&utm_medium=referral', 1)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p4-T9Tqf2zq3A8', 'p4', 'https://images.unsplash.com/photo-1777432736524-0f15d2d65bed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MTJ8fGdpYW50JTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MTMyMnww&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1777432736524-0f15d2d65bed?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MTJ8fGdpYW50JTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MTMyMnww&ixlib=rb-4.1.0&q=80&w=400', 'A panda hangs upside down from a tree branch', 'unsplash', 'Smithsonian', 'https://unsplash.com/@smithsonian?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/a-panda-hangs-upside-down-from-a-tree-branch-T9Tqf2zq3A8?utm_source=bamboo&utm_medium=referral', 2)
ON CONFLICT DO NOTHING;

INSERT INTO users (id, is_bot, name, species, age, bio, interests, location, coordinates, trait, status_text, status_updated_at, personality)
VALUES ('p9', true, 'Momo', 'red', 22, 'Zero chill, infinite bamboo. I will talk your ear off about everything.', ARRAY['gossip', 'fruit', 'dancing', 'karaoke'], 'Wolong, China',
  ST_SetSRID(ST_MakePoint(103.19, 31.03), 4326)::geography, 'Chatterbox', 'no thoughts, just vibes :happy:', '2026-12-03T22:00:00Z', 'Hyper and chatty, jumps between topics mid-sentence. Fast, excited replies with lots of exclamation marks and tiny tangents.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p9-HKyOAZkFzRM', 'p9', 'https://images.unsplash.com/photo-1656899367728-cf0194bf3aeb?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MXx8cmVkJTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MjY0Mnww&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1656899367728-cf0194bf3aeb?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MXx8cmVkJTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MjY0Mnww&ixlib=rb-4.1.0&q=80&w=400', 'a red panda on a tree branch', 'unsplash', 'Xiangkun ZHU', 'https://unsplash.com/@arttoinspire?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/a-red-panda-on-a-tree-branch-HKyOAZkFzRM?utm_source=bamboo&utm_medium=referral', 0)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p9-OApeDBma_zY', 'p9', 'https://images.unsplash.com/photo-1542880941-1abfea46bba6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8Mnx8cmVkJTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MjY0Mnww&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1542880941-1abfea46bba6?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8Mnx8cmVkJTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MjY0Mnww&ixlib=rb-4.1.0&q=80&w=400', 'red panda', 'unsplash', 'Julien Mussard', 'https://unsplash.com/@jln_msd?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/red-panda-OApeDBma_zY?utm_source=bamboo&utm_medium=referral', 1)
ON CONFLICT DO NOTHING;

INSERT INTO photos (id, user_id, url, thumb_url, alt, source, author, author_url, unsplash_url, position)
VALUES ('p9-e8t9o3eJ36o', 'p9', 'https://images.unsplash.com/photo-1590692464430-5f55e7221c94?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8M3x8cmVkJTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MjY0Mnww&ixlib=rb-4.1.0&q=80&w=1080', 'https://images.unsplash.com/photo-1590692464430-5f55e7221c94?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8M3x8cmVkJTIwcGFuZGF8ZW58MXwxfHx8MTc5NjM3MjY0Mnww&ixlib=rb-4.1.0&q=80&w=400', 'brown and black bear on brown tree branch', 'unsplash', 'Joshua J. Cotten', 'https://unsplash.com/@jcotten?utm_source=bamboo&utm_medium=referral', 'https://unsplash.com/photos/brown-and-black-bear-on-brown-tree-branch-e8t9o3eJ36o?utm_source=bamboo&utm_medium=referral', 2)
ON CONFLICT DO NOTHING;

INSERT INTO mood_posts (id, creator_user_id, caption, media, required_tier, coin_price, posted_at)
VALUES ('00000000-0000-4000-8000-000000000001', 'p1', 'Tea steeping, bamboo rustling, zero plans. Come sit with me. :happy:', '{"kind":"photo","photo":{"id":"s-fD5Tpew2k","url":"https://images.unsplash.com/photo-1527118732049-c88155f2107c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080","thumbUrl":"https://images.unsplash.com/photo-1527118732049-c88155f2107c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400","alt":"panda eating bamboo","author":"Jay Wennington","authorUrl":"https://unsplash.com/@jaywennington?utm_source=bamboo&utm_medium=referral","unsplashUrl":"https://unsplash.com/photos/panda-eating-bamboo-s-fD5Tpew2k?utm_source=bamboo&utm_medium=referral"}}'::jsonb,
  NULL, NULL, now() - interval '3 hours')
ON CONFLICT (id) DO NOTHING;

INSERT INTO mood_posts (id, creator_user_id, caption, media, required_tier, coin_price, posted_at)
VALUES ('00000000-0000-4000-8000-000000000002', 'p4', 'Tree climbing is my cardio. Try keeping up, I dare you.', '{"kind":"video","video":{"provider":"youtube","videoId":"J1gFk8XM4i4"}}'::jsonb,
  NULL, NULL, now() - interval '7 hours')
ON CONFLICT (id) DO NOTHING;

INSERT INTO mood_posts (id, creator_user_id, caption, media, required_tier, coin_price, posted_at)
VALUES ('00000000-0000-4000-8000-000000000003', 'p2', 'Dumpling selfie, extra steamy. Unlock the full spread.', '{"kind":"photo","photo":{"id":"Fmkf0HZPPsQ","url":"https://images.unsplash.com/photo-1599625042924-a22b68c0e39a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8NXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080","thumbUrl":"https://images.unsplash.com/photo-1599625042924-a22b68c0e39a?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8NXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400","alt":"panda bear on tree trunk","author":"billow926","authorUrl":"https://unsplash.com/@billow926_?utm_source=bamboo&utm_medium=referral","unsplashUrl":"https://unsplash.com/photos/panda-bear-on-tree-trunk-Fmkf0HZPPsQ?utm_source=bamboo&utm_medium=referral"}}'::jsonb,
  'plus', 15, now() - interval '11 hours')
ON CONFLICT (id) DO NOTHING;

INSERT INTO mood_posts (id, creator_user_id, caption, media, required_tier, coin_price, posted_at)
VALUES ('00000000-0000-4000-8000-000000000004', 'p3', 'Peeking through the bamboo. Don''t look. Okay, look a little.', '{"kind":"photo","photo":{"id":"ehLdoSuDLT8","url":"https://images.unsplash.com/photo-1584315918341-a6017ae8869f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8N3x8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080","thumbUrl":"https://images.unsplash.com/photo-1584315918341-a6017ae8869f?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8N3x8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=400","alt":"black and white panda bear","author":"Joshua J. Cotten","authorUrl":"https://unsplash.com/@jcotten?utm_source=bamboo&utm_medium=referral","unsplashUrl":"https://unsplash.com/photos/black-and-white-panda-bear-ehLdoSuDLT8?utm_source=bamboo&utm_medium=referral"}}'::jsonb,
  NULL, NULL, now() - interval '26 hours')
ON CONFLICT (id) DO NOTHING;
