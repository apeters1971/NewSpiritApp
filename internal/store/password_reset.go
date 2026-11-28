package store

import (
	"crypto/rand"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
)

const (
	PasswordResetWait = 2 * time.Minute
	tempPasswordLen   = 8
	tempPasswordAlpha = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"
)

var ErrPasswordResetWait = errors.New("password reset wait")

type PasswordReset struct {
	User     User
	Password string
}

func GenerateTempPassword() (string, error) {
	b := make([]byte, tempPasswordLen)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	out := make([]byte, tempPasswordLen)
	n := byte(len(tempPasswordAlpha))
	for i, v := range b {
		out[i] = tempPasswordAlpha[int(v%n)]
	}
	return string(out), nil
}

func (s *Store) ResetPassword(email string) (PasswordReset, error) {
	email = NormalizeEmail(email)
	if email == "" || !strings.Contains(email, "@") {
		return PasswordReset{}, fmt.Errorf("invalid email")
	}
	var id, resetAt string
	err := s.db.QueryRow(`SELECT id, password_reset_at FROM users WHERE email=?`, email).Scan(&id, &resetAt)
	if errors.Is(err, sql.ErrNoRows) {
		return PasswordReset{}, ErrNotFound
	}
	if err != nil {
		return PasswordReset{}, err
	}
	if resetAt != "" {
		at := parseTime(resetAt)
		if !at.IsZero() && now().Sub(at) < PasswordResetWait {
			return PasswordReset{}, ErrPasswordResetWait
		}
	}
	password, err := GenerateTempPassword()
	if err != nil {
		return PasswordReset{}, err
	}
	hash, err := hashPassword(password)
	if err != nil {
		return PasswordReset{}, err
	}
	stamp := fmtTime(now())
	if _, err := s.db.Exec(
		`UPDATE users SET password_hash=?, must_change_password=1, password_reset_at=? WHERE id=?`,
		hash, stamp, id,
	); err != nil {
		return PasswordReset{}, err
	}
	_, _ = s.db.Exec(`UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL`, stamp, id)
	u, err := s.UserByID(id)
	if err != nil {
		return PasswordReset{}, err
	}
	return PasswordReset{User: u, Password: password}, nil
}

func (s *Store) forcePasswordResetAt(id string, at time.Time) error {
	_, err := s.db.Exec(`UPDATE users SET password_reset_at=? WHERE id=?`, fmtTime(at), id)
	return err
}
