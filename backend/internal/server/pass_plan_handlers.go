package server

import (
	"bytes"
	"encoding/json"
	"net/http"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/passplan"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
)

// GetPassPlan returns the member's saved Pass Plan, or nulls if they've saved none.
func (s *Server) GetPassPlan(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	row, err := s.ent.PassPlan.Get(r.Context(), p.UserID)
	if ent.IsNotFound(err) {
		api.WriteJSON(w, http.StatusOK, api.PassPlan{State: json.RawMessage("null")})
		return
	}
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, api.PassPlan{State: row.State, UpdatedAt: api.TimePtr(row.UpdatedAt)})
}

// PutPassPlan replaces the member's saved Pass Plan with {"state": {...}}. The state must be a
// JSON object of at most api.PassPlanMaxStateBytes; Go doesn't look inside it.
func (s *Server) PutPassPlan(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	var in struct {
		State json.RawMessage `json:"state"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	state := bytes.TrimSpace(in.State)
	if len(state) == 0 || state[0] != '{' || len(state) > api.PassPlanMaxStateBytes {
		api.InvalidRequest(w)
		return
	}
	now := s.now()
	err := s.ent.PassPlan.Create().
		SetID(p.UserID).
		SetState(json.RawMessage(state)).
		SetUpdatedAt(now).
		OnConflictColumns(passplan.FieldID).
		Update(func(u *ent.PassPlanUpsert) {
			u.UpdateState()
			u.UpdateUpdatedAt()
		}).
		Exec(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusOK, api.PassPlan{State: json.RawMessage(state), UpdatedAt: api.TimePtr(now)})
}
