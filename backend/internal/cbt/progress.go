package cbt

import (
	"slices"
	"time"
	_ "time/tzdata" // "a later day" is a day in Britain, wherever the server runs
)

// Reviews is how many days until the next review after the first, second, third… successful recall
// on a different day. It's Drive = Balance's own learning design, not a DVSA requirement.
var Reviews = []int{1, 3, 7, 14, 30}

const (
	// RetainedAfter is how many different days an objective must be recalled on to count as retained.
	RetainedAfter = 3
	// LookAgainAfter and SupportAfter are how many misses in a row offer the teaching again, and add
	// the objective to the learner's plan with a nudge to ask their instructor.
	LookAgainAfter = 2
	SupportAfter   = 3
)

// Knowledge statuses.
const (
	NotStarted    = "not_started"
	Explored      = "explored"
	Practising    = "practising"
	NeedsRevision = "needs_revision"
	Understood    = "understanding_demonstrated"
	Retained      = "retained"
	ReviewDue     = "review_due"
)

// Help offered after a miss.
const (
	LookAgain = "look_again"
	Support   = "support"
)

var london = func() *time.Location {
	l, err := time.LoadLocation("Europe/London")
	if err != nil {
		panic(err)
	}
	return l
}()

func day(t time.Time) time.Time {
	t = t.In(london)
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, london)
}

// Answer is one answer as recorded. Unsure is "I'm not sure yet": never right, but counted apart
// from wrong answers.
type Answer struct {
	Question  string
	Objective string
	Kind      string // the round's kind
	Correct   bool
	Unsure    bool
	At        time.Time
}

// State is what one learner's answers say about one objective.
type State struct {
	Status        string
	Attempts      int // independent answers: baseline ones are left out
	Correct       int
	Incorrect     int
	Unsure        int
	Misses        int // wrong or unsure in a row, up to now
	Recalls       int // different days it was recalled on since the last miss
	LastAttempt   *time.Time
	NextReview    *time.Time
	AskInstructor bool // missed three times in a row and not understood since

	baselineMiss bool
}

// Help is what to offer after the latest answer.
func (s State) Help() string {
	switch {
	case s.Misses >= SupportAfter:
		return Support
	case s.Misses >= LookAgainAfter:
		return LookAgain
	}
	return ""
}

// priority orders objectives for the next round, lowest first.
func (s State) priority() int {
	switch {
	case s.Misses > 0:
		return 0
	case s.Status == ReviewDue:
		return 1
	case s.Attempts == 0 && s.baselineMiss:
		return 2
	case s.Attempts == 0:
		return 3
	}
	return 4
}

// Progress works out every objective's state from the learner's answers (oldest first) and the
// objectives they've explored. Nothing is stored but the answers, so the history always stands and
// the rules can change without rewriting it.
func Progress(answers []Answer, explored map[string]bool, now time.Time) map[string]State {
	type run struct {
		questions []string // different questions answered right in a row
		lastDay   time.Time
	}
	out, runs := map[string]State{}, map[string]*run{}
	for _, o := range Current().Objectives {
		out[o.ID], runs[o.ID] = State{}, &run{}
	}
	for _, a := range answers {
		s, known := out[a.Objective]
		if !known {
			continue // an objective since retired: its answers stay in the history
		}
		if a.Kind == Baseline {
			s.baselineMiss = !a.Correct
			out[a.Objective] = s
			continue
		}
		r, at := runs[a.Objective], a.At
		s.Attempts++
		s.LastAttempt = &at
		if a.Correct {
			s.Correct++
			s.Misses = 0
			if !slices.Contains(r.questions, a.Question) {
				r.questions = append(r.questions, a.Question)
			}
			if d := day(at); s.Recalls == 0 || d.After(r.lastDay) {
				next := d.AddDate(0, 0, Reviews[min(s.Recalls, len(Reviews)-1)])
				s.Recalls++
				r.lastDay, s.NextReview = d, &next
			}
			if len(r.questions) >= 2 {
				s.AskInstructor = false
			}
		} else {
			if a.Unsure {
				s.Unsure++
			} else {
				s.Incorrect++
			}
			s.Misses++
			s.Recalls, s.NextReview, r.questions = 0, &at, nil
			if s.Misses >= SupportAfter {
				s.AskInstructor = true
			}
		}
		out[a.Objective] = s
	}
	for id, s := range out {
		switch {
		case s.Attempts == 0 && explored[id]:
			s.Status = Explored
		case s.Attempts == 0:
			s.Status = NotStarted
		case s.Misses > 0:
			s.Status = NeedsRevision
		case !now.Before(*s.NextReview):
			s.Status = ReviewDue
		case s.Recalls >= RetainedAfter:
			s.Status = Retained
		case len(runs[id].questions) >= 2:
			s.Status = Understood
		default:
			s.Status = Practising
		}
		out[id] = s
	}
	return out
}
