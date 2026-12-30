package cbt

import (
	"math/rand/v2"
	"strings"
	"testing"
	"time"
)

const clutch, throttle = "CBT-B1-CLUTCH-001", "CBT-B1-THROTTLE-001"

func at(day, hour int) time.Time { return time.Date(2026, 12, day, hour, 0, 0, 0, time.UTC) }

func TestCurriculumIsValid(t *testing.T) {
	if err := Validate(Current(), Bank()); err != nil {
		t.Fatal(err)
	}
	for _, o := range Current().Objectives {
		if o.InstructorApproved {
			t.Errorf("%s is marked approved: only set this once Dan has checked it, then change this test", o.ID)
		}
	}
}

// The framework rules: a CBT objective can't be given a practical test's curriculum.
func TestValidateKeepsFrameworksApart(t *testing.T) {
	change := func(f func(c *Curriculum, bank []Question)) error {
		c := Current()
		c.Objectives = append([]Objective(nil), c.Objectives...)
		bank := append([]Question(nil), Bank()...)
		f(&c, bank)
		return Validate(c, bank)
	}
	for name, f := range map[string]func(c *Curriculum, bank []Question){
		"another framework":      func(c *Curriculum, _ []Question) { c.Framework = "DT1" },
		"a test's objective":     func(c *Curriculum, _ []Question) { c.Objectives[0].ID = "m1-control-clutch" },
		"no syllabus mapping":    func(c *Curriculum, _ []Question) { c.Objectives[0].Requirement = "DL25-3" },
		"the wrong section":      func(c *Curriculum, _ []Question) { c.Objectives[0].Requirement = "B2-K03" },
		"no instructor evidence": func(c *Curriculum, _ []Question) { c.Objectives[0].Evidence = []string{"online_independent_knowledge"} },
		"test marking":           func(_ *Curriculum, b []Question) { b[0].Explain = "The examiner marks this as a riding fault." },
		"unknown objective":      func(_ *Curriculum, b []Question) { b[0].Objective = "m1-control-clutch" },
	} {
		if change(f) == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

func right(q, o string, when time.Time) Answer {
	return Answer{Question: q, Objective: o, Kind: Practice, Correct: true, At: when}
}
func wrong(q, o string, when time.Time) Answer {
	return Answer{Question: q, Objective: o, Kind: Practice, At: when}
}

func TestRecallOnDifferentDays(t *testing.T) {
	var h []Answer
	step := func(a Answer, now time.Time, status string, recalls int, next string) {
		t.Helper()
		h = append(h, a)
		s := Progress(h, nil, now)[clutch]
		if s.Status != status || s.Recalls != recalls || s.NextReview.In(london).Format("2006-01-02") != next {
			t.Fatalf("after %d answers: %s, %d recalls, next %v; want %s, %d, %s", len(h), s.Status, s.Recalls, s.NextReview, status, recalls, next)
		}
	}
	step(right("a", clutch, at(1, 20)), at(1, 20), Practising, 1, "2026-12-02")
	step(right("a", clutch, at(1, 21)), at(1, 21), Practising, 1, "2026-12-02") // the same question, the same day: no more proof
	step(right("b", clutch, at(1, 22)), at(1, 22), Understood, 1, "2026-12-02") // a different one, still the same day
	if s := Progress(h, nil, at(2, 8))[clutch]; s.Status != ReviewDue {
		t.Fatalf("next morning: %s", s.Status)
	}
	step(right("c", clutch, at(2, 8)), at(2, 8), Understood, 2, "2026-12-05")
	step(right("a", clutch, at(5, 8)), at(5, 8), Retained, 3, "2026-12-12")
	step(right("b", clutch, at(12, 8)), at(12, 8), Retained, 4, "2026-12-26")
	step(wrong("c", clutch, at(26, 8)), at(26, 8), NeedsRevision, 0, "2026-12-26")
}

func TestMissesInARow(t *testing.T) {
	h := []Answer{wrong("a", clutch, at(1, 8))}
	check := func(help string, ask bool) {
		t.Helper()
		if s := Progress(h, nil, at(9, 8))[clutch]; s.Help() != help || s.AskInstructor != ask {
			t.Fatalf("after %d: help %q, ask %v; want %q, %v", len(h), s.Help(), s.AskInstructor, help, ask)
		}
	}
	check("", false)
	h = append(h, Answer{Question: "b", Objective: clutch, Kind: Practice, Unsure: true, At: at(2, 8)})
	check(LookAgain, false)
	h = append(h, wrong("c", clutch, at(3, 8)))
	check(Support, true)
	h = append(h, right("a", clutch, at(4, 8)))
	check("", true) // one right answer isn't enough to take it off the plan
	h = append(h, right("b", clutch, at(4, 9)))
	check("", false)
	s := Progress(h, nil, at(4, 9))[clutch]
	if s.Attempts != 5 || s.Correct != 2 || s.Incorrect != 2 || s.Unsure != 1 {
		t.Fatalf("counts: %+v", s)
	}
	if o := Progress(h, nil, at(4, 9))[throttle]; o.Status != NotStarted || o.Attempts != 0 {
		t.Fatalf("another objective changed: %+v", o)
	}
}

func TestBaselineIsNotRecall(t *testing.T) {
	a := right("a", clutch, at(1, 8))
	a.Kind = Baseline
	s := Progress([]Answer{a}, map[string]bool{clutch: true}, at(1, 9))[clutch]
	if s.Status != Explored || s.Attempts != 0 || s.NextReview != nil {
		t.Fatalf("a baseline answer counted: %+v", s)
	}
}

func TestDraw(t *testing.T) {
	rng := rand.New(rand.NewPCG(1, 2))
	first := map[string]string{}
	for _, q := range Bank() {
		if first[q.Objective] == "" {
			first[q.Objective] = q.ID
		}
	}
	h := []Answer{right(first[throttle], throttle, at(1, 8)), wrong(first[clutch], clutch, at(1, 8))}
	for range 50 {
		qs := Draw(Practice, Progress(h, nil, at(1, 9)), h, rng)
		seen := map[string]bool{}
		for _, q := range qs {
			if seen[q.Objective] {
				t.Fatal("an objective asked twice in a round")
			}
			seen[q.Objective] = true
		}
		if len(qs) != RoundSize || qs[0].Objective != clutch || qs[0].ID == first[clutch] {
			t.Fatalf("the missed objective should come first, as a different question: %+v", qs[0])
		}
		if seen[throttle] {
			t.Fatal("one already answered came before ones not asked yet")
		}
		if due := Draw(Practice, Progress(h, nil, at(2, 9)), h, rng); due[1].Objective != throttle {
			t.Fatalf("revision due should come second, got %s", due[1].Objective)
		}
	}
}

func TestPresentShufflesTheAnswer(t *testing.T) {
	rng := rand.New(rand.NewPCG(1, 2))
	for _, q := range Bank() {
		places := map[int]bool{}
		for range 60 {
			s := Present(q, rng)
			places[s.Answer] = true
			want := q.Control
			if q.Kind == Choice {
				want = q.Options[0].Text
			}
			if s.Options[s.Answer].Text != want {
				t.Fatalf("%s: wrong answer key", q.ID)
			}
			for i, o := range s.Options {
				if i != s.Answer && strings.TrimSpace(o.Why) == "" {
					t.Fatalf("%s: option %q doesn't say why it's wrong", q.ID, o.Text)
				}
			}
		}
		if q.Kind == Choice && len(places) != options {
			t.Errorf("%s: the answer is only ever in places %v", q.ID, places)
		}
	}
}
