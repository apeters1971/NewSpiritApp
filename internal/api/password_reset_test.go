package api

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/apeters/newspirit/internal/hub"
	"github.com/apeters/newspirit/internal/mail"
	"github.com/apeters/newspirit/internal/store"
)

func TestPasswordResetMail(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "pw-reset-api.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	box := &mail.Memory{}
	s := New(st, hub.New(), Options{ControllerSecret: "dev-secret", Mailer: box}, nil, nil)
	ts := httptest.NewServer(s.Handler())
	t.Cleanup(ts.Close)

	ada, err := st.CreateUser("Ada", "ada@example.com", "secret1", store.RoleChoir, "Sopran")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.ChangeOwnPassword(ada.ID, "secret2"); err != nil {
		t.Fatal(err)
	}

	c := &http.Client{}
	status, out := doJSON(t, c, http.MethodPost, ts.URL+"/api/password-reset", map[string]string{"email": "nobody@example.com"})
	if status != http.StatusOK || out["ok"] != true || len(box.Messages) != 0 {
		t.Fatalf("unknown %d %+v mail %+v", status, out, box.Messages)
	}
	status, out = doJSON(t, c, http.MethodPost, ts.URL+"/api/password-reset", map[string]string{"email": "ada@example.com"})
	if status != http.StatusOK || out["ok"] != true || len(box.Messages) != 1 {
		t.Fatalf("reset %d %+v mail %+v", status, out, box.Messages)
	}
	body := box.Messages[0].Body
	if !strings.Contains(body, "Hallo Ada") || box.Messages[0].To != "ada@example.com" {
		t.Fatalf("mail %+v", box.Messages[0])
	}
	temp := ""
	for _, line := range strings.Split(body, "\n") {
		line = strings.TrimSpace(line)
		if len(line) == 8 && !strings.Contains(line, " ") {
			temp = line
			break
		}
	}
	if temp == "" {
		t.Fatalf("temp missing %q", body)
	}
	if _, _, err := st.Login("ada@example.com", "secret2"); err != store.ErrUnauthorized {
		t.Fatalf("old password %v", err)
	}
	u, _, err := st.Login("ada@example.com", temp)
	if err != nil || !u.MustChangePassword {
		t.Fatalf("temp login %+v %v", u, err)
	}

	box.Messages = nil
	status, out = doJSON(t, c, http.MethodPost, ts.URL+"/api/password-reset", map[string]string{"email": "ada@example.com"})
	if status != http.StatusOK || out["ok"] != true || len(box.Messages) != 0 {
		t.Fatalf("wait %d %+v mail %+v", status, out, box.Messages)
	}
}
