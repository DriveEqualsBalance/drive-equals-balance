package neonauth_test

import (
	"bytes"
	"context"
	"log"
	"net/http"
	"strings"
	"testing"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/neonauth/neonauthtest"
)

// captureLog sends the standard logger to a buffer for the test.
func captureLog(t *testing.T) *bytes.Buffer {
	var buf bytes.Buffer
	prev, flags := log.Writer(), log.Flags()
	log.SetOutput(&buf)
	t.Cleanup(func() { log.SetOutput(prev); log.SetFlags(flags) })
	return &buf
}

// DeleteUser resolves the branch from the endpoint id in the Auth URL's host once, then deletes
// with the project API key as a bearer token.
func TestAdminDeleteUser(t *testing.T) {
	logs := captureLog(t)
	f := neonauthtest.NewFakeAPI(t)
	var deleted []string
	f.OnDelete(func(id string) bool { deleted = append(deleted, id); return true })
	a := neonauth.NewAdmin(f.URL(), f.Key, f.Project, f.AuthBaseURL(), nil)

	for _, id := range []string{"user-1", "user-2"} {
		if ok, err := a.DeleteUser(context.Background(), id); err != nil || !ok {
			t.Fatalf("delete %s: %v, %v; want true, nil", id, ok, err)
		}
	}
	if strings.Join(deleted, ",") != "user-1,user-2" {
		t.Fatalf("deleted %v", deleted)
	}
	if n := f.EndpointLookups(); n != 1 {
		t.Errorf("endpoint looked up %d times, want once", n)
	}
	for _, h := range f.Headers() {
		if h.Get("Authorization") != "Bearer "+f.Key || h.Get("Accept") != "application/json" {
			t.Errorf("headers %v", h)
		}
	}
	if strings.Contains(logs.String(), f.Key) {
		t.Error("the key was logged")
	}
}

// 404 from the delete counts as already deleted: no error, but not deleted by this call.
func TestAdminDeleteUserNotFound(t *testing.T) {
	f := neonauthtest.NewFakeAPI(t)
	f.FailDeletes(http.StatusNotFound)
	a := neonauth.NewAdmin(f.URL(), f.Key, f.Project, f.AuthBaseURL(), nil)
	if ok, err := a.DeleteUser(context.Background(), "gone"); err != nil || ok {
		t.Fatalf("404: %v, %v; want false, nil", ok, err)
	}
}

// Failures are errors that never carry the key.
func TestAdminDeleteUserErrors(t *testing.T) {
	logs := captureLog(t)
	f := neonauthtest.NewFakeAPI(t)

	f.FailDeletes(http.StatusInternalServerError)
	a := neonauth.NewAdmin(f.URL(), f.Key, f.Project, f.AuthBaseURL(), nil)
	ok, err := a.DeleteUser(context.Background(), "user-1")
	if err == nil || ok {
		t.Fatalf("500: %v, %v", ok, err)
	}
	if strings.Contains(err.Error(), f.Key) {
		t.Errorf("error carries the key: %v", err)
	}

	// The endpoint lookup failing (wrong key; a project that doesn't have the endpoint) is an error
	// too, and nothing is deleted.
	for name, a := range map[string]*neonauth.Admin{
		"wrong key":     neonauth.NewAdmin(f.URL(), "napi_wrong_key_0123456789", f.Project, f.AuthBaseURL(), nil),
		"other project": neonauth.NewAdmin(f.URL(), f.Key, "proj-other", f.AuthBaseURL(), nil),
		"no ep- label":  neonauth.NewAdmin(f.URL(), f.Key, f.Project, "https://auth.example.com/neondb/auth", nil),
		"unreachable":   neonauth.NewAdmin("http://127.0.0.1:1", f.Key, f.Project, f.AuthBaseURL(), nil),
		"cancelled ctx": neonauth.NewAdmin(f.URL(), f.Key, f.Project, f.AuthBaseURL(), nil),
	} {
		ctx := context.Background()
		if name == "cancelled ctx" {
			c, cancel := context.WithCancel(ctx)
			cancel()
			ctx = c
		}
		before := len(f.Deletes())
		_, err := a.DeleteUser(ctx, "user-1")
		if err == nil {
			t.Errorf("%s: nil error", name)
			continue
		}
		if strings.Contains(err.Error(), f.Key) {
			t.Errorf("%s: error carries the key: %v", name, err)
		}
		if len(f.Deletes()) != before {
			t.Errorf("%s: a delete was sent", name)
		}
	}
	if strings.Contains(logs.String(), f.Key) {
		t.Error("the key was logged")
	}
}

// A failed lookup isn't cached: the next delete looks the branch up again.
func TestAdminRetriesLookup(t *testing.T) {
	f := neonauthtest.NewFakeAPI(t)
	f.FailLookups(http.StatusServiceUnavailable)
	a := neonauth.NewAdmin(f.URL(), f.Key, f.Project, f.AuthBaseURL(), nil)
	if _, err := a.DeleteUser(context.Background(), "user-1"); err == nil {
		t.Fatal("a failed lookup still deleted")
	}
	f.FailLookups(0)
	if _, err := a.DeleteUser(context.Background(), "user-1"); err != nil {
		t.Fatalf("after the project exists: %v", err)
	}
	if n := f.EndpointLookups(); n != 2 {
		t.Errorf("lookups %d, want 2", n)
	}
}
