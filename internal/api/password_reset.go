package api

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/apeters/newspirit/internal/store"
)

func (s *Server) handlePasswordReset(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	email := store.NormalizeEmail(body.Email)
	if email == "" || !strings.Contains(email, "@") {
		writeError(w, http.StatusBadRequest, "invalid email")
		return
	}
	reset, err := s.Store.ResetPassword(email)
	if errors.Is(err, store.ErrNotFound) || errors.Is(err, store.ErrPasswordResetWait) {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}
	if err != nil {
		writeStoreError(w, err)
		return
	}
	if err := s.mailer().Send(reset.User.Email, passwordResetSubject(), passwordResetBody(reset.User.Nickname, reset.Password)); err != nil {
		writeError(w, http.StatusBadGateway, "mail failed")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func passwordResetSubject() string {
	return "New Spirit: neues Passwort"
}

func passwordResetBody(nickname, password string) string {
	name := strings.TrimSpace(nickname)
	if name == "" {
		name = "du"
	}
	return strings.Join([]string{
		"Hallo " + name + ",",
		"",
		"hier ist ein Einmal-Passwort für New Spirit:",
		"",
		password,
		"",
		"Melde dich damit an und wähle danach ein eigenes Passwort.",
		"",
		"—",
		"",
		"Hello " + name + ",",
		"",
		"here is a one-time password for New Spirit:",
		"",
		password,
		"",
		"Sign in with it, then choose your own password.",
	}, "\n")
}
