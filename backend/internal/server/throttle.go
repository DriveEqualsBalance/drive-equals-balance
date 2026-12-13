package server

import (
	"context"
	"sync"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/loginthrottle"
)

// Failed-password throttling, stored in login_throttle so it survives restarts. Keys are HMACs of
// the normalised email (whether or not the account exists, so the throttle never reveals that) and
// of the client IP.
//
// From throttleFrom failures on: a growing delay (1, 2, 4 … 60 s) during which attempts get 429
// without the password being checked. Account keys lock for lockFor after lockAfter failures; IP
// keys only delay. A success or a reset clears the account key. Locks are never permanent.

type throttleRow struct {
	failures    int
	lastFailed  time.Time
	lockedUntil time.Time
}

func toThrottleRow(t *ent.LoginThrottle, err error) (*throttleRow, error) {
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	row := &throttleRow{failures: t.Failures, lastFailed: t.LastFailedAt}
	if t.LockedUntil != nil {
		row.lockedUntil = *t.LockedUntil
	}
	return row, nil
}

func (s *Server) loadThrottle(ctx context.Context, key []byte) (*throttleRow, error) {
	return toThrottleRow(s.ent.LoginThrottle.Get(ctx, key))
}

// effective returns the failure count that still counts at now (0 after decay or an expired lock).
func effective(row *throttleRow, now time.Time, decay time.Duration) int {
	if row == nil {
		return 0
	}
	if !row.lockedUntil.IsZero() && !now.Before(row.lockedUntil) {
		return 0
	}
	if now.Sub(row.lastFailed) > decay {
		return 0
	}
	return row.failures
}

func delayFor(failures int) time.Duration {
	if failures < throttleFrom {
		return 0
	}
	d := time.Second << (failures - throttleFrom)
	if d > maxDelay || d <= 0 {
		d = maxDelay
	}
	return d
}

// throttleWait returns how long the caller must wait before another password check for key, or 0.
func (s *Server) throttleWait(ctx context.Context, key []byte, decay time.Duration) (time.Duration, error) {
	row, err := s.loadThrottle(ctx, key)
	if err != nil || row == nil {
		return 0, err
	}
	now := s.now()
	if now.Before(row.lockedUntil) {
		return row.lockedUntil.Sub(now), nil
	}
	f := effective(row, now, decay)
	if until := row.lastFailed.Add(delayFor(f)); f >= throttleFrom && now.Before(until) {
		return until.Sub(now), nil
	}
	return 0, nil
}

// throttleFail records a failure. If lockAt > 0 and the count reaches it, the key is locked and
// lockedNow is true.
//
// The read-compute-write runs on a locked row: the row is created if missing (failures 0, which
// effective counts as 0), then read FOR UPDATE, so concurrent failures for one key queue and each
// sees the previous one's count. Under READ COMMITTED a plain read-then-upsert would lose
// increments.
func (s *Server) throttleFail(ctx context.Context, key []byte, decay time.Duration, lockAt int) (lockedNow bool, err error) {
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		now := s.now()
		if err := tx.LoginThrottle.Create().
			SetID(key).
			SetFailures(0).
			SetLastFailedAt(now).
			OnConflictColumns(loginthrottle.FieldID).
			Ignore().
			Exec(ctx); err != nil {
			return err
		}
		row, err := toThrottleRow(tx.LoginThrottle.Query().Where(loginthrottle.ID(key)).ForUpdate().Only(ctx))
		if err != nil {
			return err
		}
		f := effective(row, now, decay) + 1
		upd := tx.LoginThrottle.UpdateOneID(key).SetFailures(f).SetLastFailedAt(now)
		if lockAt > 0 && f >= lockAt {
			upd.SetLockedUntil(now.Add(lockFor))
			lockedNow = true
		} else {
			upd.ClearLockedUntil()
		}
		return upd.Exec(ctx)
	})
	return lockedNow, err
}

func (s *Server) throttleClear(ctx context.Context, key []byte) error {
	_, err := s.ent.LoginThrottle.Delete().Where(loginthrottle.ID(key)).Exec(ctx)
	return err
}

// limiter is an in-process fixed-window request counter per key (route + IP). It is enough for a
// single instance; edge rate-limit rules take over when the site is behind Cloudflare.
type limiter struct {
	mu        sync.Mutex
	perMinute int
	windows   map[string]*window
	lastSweep time.Time
}

type window struct {
	start time.Time
	n     int
}

func newLimiter(perMinute int) *limiter {
	return &limiter{perMinute: perMinute, windows: map[string]*window{}}
}

func (l *limiter) allow(key string, now time.Time) (bool, time.Duration) {
	if l.perMinute <= 0 {
		return true, 0
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.lastSweep) > time.Minute {
		for k, w := range l.windows {
			if now.Sub(w.start) >= time.Minute {
				delete(l.windows, k)
			}
		}
		l.lastSweep = now
	}
	w := l.windows[key]
	if w == nil || now.Sub(w.start) >= time.Minute {
		w = &window{start: now}
		l.windows[key] = w
	}
	if w.n >= l.perMinute {
		return false, w.start.Add(time.Minute).Sub(now)
	}
	w.n++
	return true, 0
}
