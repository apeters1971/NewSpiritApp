package store

import (
	"errors"
	"path/filepath"
	"testing"
	"time"
)

func TestResetPassword(t *testing.T) {
	st, err := Open(filepath.Join(t.TempDir(), "pw-reset.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()

	ada, err := st.CreateUser("Ada", "ada@example.com", "secret1", RoleChoir, "Sopran")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.ChangeOwnPassword(ada.ID, "secret2"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := st.Login("ada@example.com", "secret2"); err != nil {
		t.Fatal(err)
	}

	if _, err := st.ResetPassword("nobody@example.com"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unknown %v", err)
	}
	reset, err := st.ResetPassword("  Ada@Example.com  ")
	if err != nil || reset.Password == "" || len(reset.Password) != tempPasswordLen || reset.User.ID != ada.ID {
		t.Fatalf("reset %+v %v", reset, err)
	}
	if !reset.User.MustChangePassword {
		t.Fatal("must change")
	}
	if _, _, err := st.Login("ada@example.com", "secret2"); err != ErrUnauthorized {
		t.Fatalf("old password %v", err)
	}
	u, _, err := st.Login("ada@example.com", reset.Password)
	if err != nil || !u.MustChangePassword {
		t.Fatalf("temp login %+v %v", u, err)
	}

	if _, err := st.ResetPassword("ada@example.com"); !errors.Is(err, ErrPasswordResetWait) {
		t.Fatalf("wait %v", err)
	}
	if err := st.forcePasswordResetAt(ada.ID, now().Add(-PasswordResetWait-time.Second)); err != nil {
		t.Fatal(err)
	}
	again, err := st.ResetPassword("ada@example.com")
	if err != nil || again.Password == reset.Password {
		t.Fatalf("second %+v %v", again, err)
	}
}
