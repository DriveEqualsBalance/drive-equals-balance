package neonauthtest

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
)

// FakeAPI is a fake Neon management API (console.neon.tech/api/v2) with one project, one endpoint
// on one branch, and the Neon Auth user delete. It never talks to the real Neon.
type FakeAPI struct {
	Key, Project, Endpoint, Branch string

	srv *httptest.Server

	mu              sync.Mutex
	endpointLookups int
	branchLookups   int
	branchFlags     map[string]any // the branch's default/primary flags as GET /branches/{b} answers them
	deletes         []string       // user ids whose delete reached the fake (whatever it answered)
	deleteStatus    int            // 0: delete succeeds (200); else the delete answers this status
	afterStatus     int            // 0: normal; else the delete happens, then answers this status (a lost answer)
	lookupStatus    int            // 0: endpoint lookup succeeds; else it answers this status
	onDelete        func(userID string) bool
	headers         []http.Header
}

// NewFakeAPI starts a fake Neon API, closed when the test ends.
func NewFakeAPI(t testing.TB) *FakeAPI {
	f := &FakeAPI{Key: "napi_test_key_do_not_log_0123456789", Project: "proj-test-123", Endpoint: "ep-test-river-123", Branch: "br-test-456",
		branchFlags: map[string]any{"default": false, "primary": false}}
	f.srv = httptest.NewServer(http.HandlerFunc(f.serve))
	t.Cleanup(f.srv.Close)
	return f
}

// URL is the API base, as NEON_API_URL.
func (f *FakeAPI) URL() string { return f.srv.URL }

// AuthBaseURL is a NEON_AUTH_BASE_URL whose host's first label is the fake's endpoint id.
func (f *FakeAPI) AuthBaseURL() string {
	return "https://" + f.Endpoint + ".neonauth.example.com/neondb/auth"
}

// FailDeletes makes user deletes answer status (0 restores success).
func (f *FakeAPI) FailDeletes(status int) {
	f.mu.Lock()
	f.deleteStatus = status
	f.mu.Unlock()
}

// FailLookups makes endpoint lookups answer status (0 restores success).
func (f *FakeAPI) FailLookups(status int) {
	f.mu.Lock()
	f.lookupStatus = status
	f.mu.Unlock()
}

// FailAfterDeletes makes user deletes really delete, then answer status (0 restores success):
// Neon did the work but the caller sees a failure.
func (f *FakeAPI) FailAfterDeletes(status int) {
	f.mu.Lock()
	f.afterStatus = status
	f.mu.Unlock()
}

// OnDelete runs fn for each user delete (to remove the user from a stand-in schema). fn reports
// whether the user existed; if not, the delete answers 404 as Neon does. Without fn every delete
// finds its user.
func (f *FakeAPI) OnDelete(fn func(userID string) bool) {
	f.mu.Lock()
	f.onDelete = fn
	f.mu.Unlock()
}

// SetBranchFlags sets the "default" and "primary" fields GET /projects/{p}/branches/{b} answers
// with; a nil map leaves both out (flags unknown).
func (f *FakeAPI) SetBranchFlags(flags map[string]any) {
	f.mu.Lock()
	f.branchFlags = flags
	f.mu.Unlock()
}

// BranchLookups counts GET /projects/{p}/branches/{b} requests.
func (f *FakeAPI) BranchLookups() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.branchLookups
}

// EndpointLookups counts GET /projects/{p}/endpoints/{ep} requests.
func (f *FakeAPI) EndpointLookups() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.endpointLookups
}

// Deletes lists the user ids whose delete request reached the fake.
func (f *FakeAPI) Deletes() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]string(nil), f.deletes...)
}

// Headers lists the headers of every request received.
func (f *FakeAPI) Headers() []http.Header {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]http.Header(nil), f.headers...)
}

func (f *FakeAPI) serve(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	f.headers = append(f.headers, r.Header.Clone())
	f.mu.Unlock()
	if r.Header.Get("Authorization") != "Bearer "+f.Key {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"message": "authentication required"})
		return
	}
	parts := strings.Split(strings.Trim(r.URL.Path, "/"), "/")
	switch {
	case r.Method == http.MethodGet && len(parts) == 4 && parts[0] == "projects" && parts[2] == "endpoints":
		f.mu.Lock()
		f.endpointLookups++
		status := f.lookupStatus
		f.mu.Unlock()
		if status != 0 {
			writeJSON(w, status, map[string]any{"message": "fake failure"})
			return
		}
		if parts[1] != f.Project || parts[3] != f.Endpoint {
			writeJSON(w, http.StatusNotFound, map[string]any{"message": "not found"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"endpoint": map[string]any{"id": f.Endpoint, "project_id": f.Project, "branch_id": f.Branch}})
	case r.Method == http.MethodGet && len(parts) == 4 && parts[0] == "projects" && parts[2] == "branches":
		f.mu.Lock()
		f.branchLookups++
		branch := map[string]any{"id": f.Branch, "project_id": f.Project, "name": "preview/feature"}
		for k, v := range f.branchFlags {
			branch[k] = v
		}
		f.mu.Unlock()
		if parts[1] != f.Project || parts[3] != f.Branch {
			writeJSON(w, http.StatusNotFound, map[string]any{"message": "not found"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"branch": branch})
	case r.Method == http.MethodDelete && len(parts) == 7 && parts[0] == "projects" && parts[2] == "branches" && parts[4] == "auth" && parts[5] == "users":
		id := parts[6]
		f.mu.Lock()
		f.deletes = append(f.deletes, id)
		status, after, onDelete := f.deleteStatus, f.afterStatus, f.onDelete
		f.mu.Unlock()
		if parts[1] != f.Project || parts[3] != f.Branch {
			writeJSON(w, http.StatusNotFound, map[string]any{"message": "branch not found"})
			return
		}
		if status != 0 {
			writeJSON(w, status, map[string]any{"message": "fake failure"})
			return
		}
		if onDelete != nil && !onDelete(id) {
			writeJSON(w, http.StatusNotFound, map[string]any{"message": "user not found"})
			return
		}
		if after != 0 {
			writeJSON(w, after, map[string]any{"message": "fake failure after deleting"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{})
	default:
		writeJSON(w, http.StatusNotFound, map[string]any{"message": "not found"})
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}
