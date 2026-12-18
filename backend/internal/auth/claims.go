package auth

import (
	"context"
	"errors"
	"strings"
)

type CustomClaims struct {
	Email string `json:"https://api.bamboo/email"`
}

func (c *CustomClaims) Validate(context.Context) error {
	if c.Email != "" && strings.TrimSpace(c.Email) != c.Email {
		return errors.New("email claim contains surrounding whitespace")
	}
	return nil
}
