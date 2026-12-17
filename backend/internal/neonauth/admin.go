package neonauth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

// adminTimeout bounds each Neon management API call (the caller's context may cut it shorter).
const adminTimeout = 10 * time.Second

// Admin calls Neon's management API with a project-scoped API key, to delete a Neon Auth user
// (self-service deletion is switched off on Neon). Errors never carry the key.
type Admin struct {
	apiURL   string
	key      string
	project  string
	endpoint string // the ep-… id: the first DNS label of NEON_AUTH_BASE_URL's host ("" if it isn't one)
	client   *http.Client

	refuseDefault bool // a preview: never act on the project's default (production) branch

	mu     sync.Mutex
	branch string // cached once looked up (and, on a preview, checked)
}

// ErrDefaultBranch is the answer on a preview whose NEON_AUTH_BASE_URL names the project's
// default (production) branch, or a branch whose default/primary flags can't be read.
var ErrDefaultBranch = errors.New("neon admin: refusing the project's default (production) branch on a preview")

// RefuseDefaultBranch makes the client refuse to act if the branch it resolves is the project's
// default or primary branch (or its flags are unknown): set on a Vercel preview, so a preview
// given production's Auth URL can never delete production users. Mirrors isProductionBranch in
// scripts/neon-preview-auth.mjs. Call it before first use.
func (a *Admin) RefuseDefaultBranch() { a.refuseDefault = true }

// Ready resolves (and on a preview checks) the branch, so a caller can find out before changing
// anything whether DeleteUser can work. ErrDefaultBranch is permanent; other errors may pass.
func (a *Admin) Ready(ctx context.Context) error {
	_, err := a.branchID(ctx)
	return err
}

// NewAdmin returns a client for apiURL (e.g. https://console.neon.tech/api/v2) and the project.
// The branch is found from authBaseURL's host (ep-….neonauth.…) on the first delete and cached.
// A nil client means one with a 10 s timeout.
func NewAdmin(apiURL, apiKey, projectID, authBaseURL string, client *http.Client) *Admin {
	if client == nil {
		client = &http.Client{Timeout: adminTimeout}
	}
	return &Admin{
		apiURL:   strings.TrimRight(apiURL, "/"),
		key:      apiKey,
		project:  projectID,
		endpoint: EndpointID(authBaseURL),
		client:   client,
	}
}

// EndpointID is the Neon endpoint id in a NEON_AUTH_BASE_URL: its host's first DNS label when
// that starts with "ep-", else "".
func EndpointID(authBaseURL string) string {
	u, err := url.Parse(authBaseURL)
	if err != nil {
		return ""
	}
	label, _, _ := strings.Cut(u.Hostname(), ".")
	if !strings.HasPrefix(label, "ep-") {
		return ""
	}
	return label
}

// DeleteUser deletes the Neon Auth user (and their account, session and verification rows) on
// this branch. deleted is true when this call deleted the user (2xx), false when Neon answered 404
// (already deleted, by an earlier or concurrent request); err is any other outcome.
func (a *Admin) DeleteUser(ctx context.Context, userID string) (deleted bool, err error) {
	if userID == "" {
		return false, errors.New("neon admin: empty user id")
	}
	branch, err := a.branchID(ctx)
	if err != nil {
		return false, err
	}
	status, _, err := a.call(ctx, http.MethodDelete,
		"/projects/"+url.PathEscape(a.project)+"/branches/"+url.PathEscape(branch)+"/auth/users/"+url.PathEscape(userID))
	if err != nil {
		return false, fmt.Errorf("neon admin: delete user: %w", err)
	}
	switch {
	case status == http.StatusNotFound:
		return false, nil
	case status >= 200 && status < 300:
		return true, nil
	default:
		return false, fmt.Errorf("neon admin: delete user: status %d", status)
	}
}

// branchID returns the cached branch id, looking it up from the endpoint if needed. Only a
// successful lookup is cached.
func (a *Admin) branchID(ctx context.Context) (string, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.branch != "" {
		return a.branch, nil
	}
	if a.endpoint == "" {
		return "", errors.New("neon admin: NEON_AUTH_BASE_URL's host doesn't start with an ep-… endpoint id")
	}
	status, body, err := a.call(ctx, http.MethodGet, "/projects/"+url.PathEscape(a.project)+"/endpoints/"+url.PathEscape(a.endpoint))
	if err != nil {
		return "", fmt.Errorf("neon admin: endpoint lookup: %w", err)
	}
	if status != http.StatusOK {
		return "", fmt.Errorf("neon admin: endpoint lookup: status %d", status)
	}
	var v struct {
		Endpoint struct {
			BranchID string `json:"branch_id"`
		} `json:"endpoint"`
	}
	if err := json.Unmarshal(body, &v); err != nil || v.Endpoint.BranchID == "" {
		return "", errors.New("neon admin: endpoint lookup: no branch_id in the answer")
	}
	if a.refuseDefault {
		if err := a.checkNotDefault(ctx, v.Endpoint.BranchID); err != nil {
			return "", err
		}
	}
	a.branch = v.Endpoint.BranchID
	return a.branch, nil
}

// checkNotDefault looks the branch up and returns ErrDefaultBranch if it is the project's default
// or primary branch, or if the answer doesn't say (fail safe).
func (a *Admin) checkNotDefault(ctx context.Context, branch string) error {
	status, body, err := a.call(ctx, http.MethodGet, "/projects/"+url.PathEscape(a.project)+"/branches/"+url.PathEscape(branch))
	if err != nil {
		return fmt.Errorf("neon admin: branch lookup: %w", err)
	}
	if status != http.StatusOK {
		return fmt.Errorf("neon admin: branch lookup: status %d", status)
	}
	var v struct {
		Branch struct {
			Default *bool `json:"default"`
			Primary *bool `json:"primary"`
		} `json:"branch"`
	}
	if err := json.Unmarshal(body, &v); err != nil || v.Branch.Default == nil || *v.Branch.Default ||
		(v.Branch.Primary != nil && *v.Branch.Primary) {
		return ErrDefaultBranch
	}
	return nil
}

// call sends one authenticated request and returns the status and up to 64 KiB of body. Transport
// errors are reduced to their cause so neither the key nor the URL query can leak into them.
func (a *Admin) call(ctx context.Context, method, path string) (int, []byte, error) {
	req, err := http.NewRequestWithContext(ctx, method, a.apiURL+path, nil)
	if err != nil {
		return 0, nil, errors.New("bad request URL")
	}
	req.Header.Set("Authorization", "Bearer "+a.key)
	req.Header.Set("Accept", "application/json")
	resp, err := a.client.Do(req)
	if err != nil {
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err
		}
		return 0, nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	return resp.StatusCode, body, nil
}
