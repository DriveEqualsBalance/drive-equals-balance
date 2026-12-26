package server

import (
	"fmt"
	"testing"
	"time"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
)

type startedQuiz struct {
	id       string
	passMark int
	qids     []string
}

func (h *harness) startQuiz(tok string, body map[string]any) startedQuiz {
	h.t.Helper()
	r := h.do("POST", "/api/quiz/attempts", tok, body)
	h.expect(r, 201, "")
	qs, _ := r.body["questions"].([]any)
	out := startedQuiz{id: r.str("id"), passMark: int(r.body["passMark"].(float64))}
	for _, q := range qs {
		m := q.(map[string]any)
		if _, leaked := m["answer"]; leaked {
			h.t.Fatalf("question %v leaks its answer", m)
		}
		if opts, _ := m["options"].([]any); len(opts) != quiz.Options {
			h.t.Fatalf("question %v has %d options", m["id"], len(opts))
		}
		out.qids = append(out.qids, m["id"].(string))
	}
	return out
}

func (h *harness) answer(tok, attempt, question string, choice int) resp {
	return h.do("POST", "/api/quiz/attempts/"+attempt+"/answers", tok, map[string]any{"question": question, "choice": choice})
}

// An area quiz is 10 of the area's questions; answering them all right passes, and each answer
// says which option was right.
func TestQuizAreaPass(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	q := h.startQuiz(tok, map[string]any{"scope": "m1-u-turn"})
	if len(q.qids) != quiz.AreaSize || q.passMark != 8 {
		t.Fatalf("got %d questions, pass mark %d", len(q.qids), q.passMark)
	}
	for i, id := range q.qids {
		right := quiz.Shown(q.id, id)
		r := h.answer(tok, q.id, id, right)
		h.expect(r, 200, "")
		if r.body["correct"] != true || int(r.body["answer"].(float64)) != right || r.str("explain") == "" || r.str("source") == "" {
			t.Fatalf("answer %d: %s", i, r.Body)
		}
		last := i == len(q.qids)-1
		if r.body["finished"] != last || r.body["passed"] != last || int(r.body["score"].(float64)) != i+1 {
			t.Fatalf("answer %d: %s", i, r.Body)
		}
	}
	if n := h.count(`SELECT count(*) FROM quiz_attempts WHERE finished_at IS NOT NULL AND score = 10`); n != 1 {
		t.Fatalf("finished attempts = %d", n)
	}
}

// Three wrong answers out of ten is a fail; a second answer to the same question is refused and
// doesn't change the score.
func TestQuizFailAndDoubleAnswer(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	q := h.startQuiz(tok, map[string]any{"scope": "m2-junctions-right"})
	for i, id := range q.qids {
		choice := quiz.Shown(q.id, id)
		if i < 3 {
			choice = (choice + 1) % quiz.Options
		}
		r := h.answer(tok, q.id, id, choice)
		h.expect(r, 200, "")
		if i == 0 {
			h.expect(h.answer(tok, q.id, id, quiz.Shown(q.id, id)), 409, "already_answered")
		}
		if i == len(q.qids)-1 && (r.body["passed"] != false || int(r.body["score"].(float64)) != 7) {
			t.Fatalf("last answer: %s", r.Body)
		}
	}
}

func TestQuizRejects(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	for name, body := range map[string]map[string]any{
		"unknown area":        {"scope": "m9-nope"},
		"area with areas":     {"scope": "m1-u-turn", "areas": []string{"m1-slalom"}},
		"final without areas": {"scope": "final"},
		"final unknown area":  {"scope": "final", "areas": []string{"m1-u-turn", "x"}},
		"unknown set":         {"scope": "m1-u-turn", "set": "nope"},
		"final repeated":      {"scope": "final", "areas": []string{"m1-u-turn", "m1-u-turn"}},
	} {
		if r := h.do("POST", "/api/quiz/attempts", tok, body); r.Code != 400 {
			t.Errorf("%s: %d %s", name, r.Code, r.Body)
		}
	}
	q := h.startQuiz(tok, map[string]any{"scope": "m1-u-turn"})
	h.expect(h.answer(tok, q.id, "not-in-attempt", 0), 400, "invalid_request")
	h.expect(h.answer(tok, q.id, q.qids[0], 4), 400, "invalid_request")
	h.expect(h.do("POST", "/api/quiz/attempts/"+q.id+"/answers", tok, map[string]any{"question": q.qids[0]}), 400, "invalid_request")
	other := h.member("other@example.com")
	h.expect(h.answer(other, q.id, q.qids[0], 0), 404, "not_found")
	h.expect(h.do("POST", "/api/quiz/attempts", "", map[string]any{"scope": "m1-u-turn"}), 401, "unauthenticated")

	// Starting again replaces an unfinished attempt at that scope.
	again := h.startQuiz(tok, map[string]any{"scope": "m1-u-turn"})
	h.expect(h.answer(tok, q.id, q.qids[0], 0), 404, "not_found")
	if n := h.count(`SELECT count(*) FROM quiz_attempts`); n != 1 || again.id == q.id {
		t.Fatalf("attempts = %d", n)
	}

	// A question removed from the bank mid-attempt: 410, not 500.
	h.exec(`DELETE FROM quiz_questions WHERE id = $1`, again.qids[0])
	h.expect(h.answer(tok, again.id, again.qids[0], 0), 410, "quiz_changed")
}

// "set": "cbt" asks only the CBT course's questions; without it none of the CBT-only ones appear.
func TestQuizCBTSet(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	sources := func(q startedQuiz) int {
		n := 0
		for _, id := range q.qids {
			n += h.count(`SELECT count(*) FROM quiz_questions WHERE id = $1 AND source IN ('CBT syllabus', 'ATB manual')`, id)
		}
		return n
	}
	// The U-turn's CBT questions were all written for the course.
	if q := h.startQuiz(tok, map[string]any{"scope": "m1-u-turn", "set": "cbt"}); len(q.qids) != 10 || sources(q) != 10 {
		t.Errorf("cbt set: %d questions, %d of them CBT's", len(q.qids), sources(q))
	}
	if q := h.startQuiz(tok, map[string]any{"scope": "m1-u-turn"}); len(q.qids) != 10 || sources(q) != 0 {
		t.Errorf("ordinary set: %d questions, %d of them CBT's", len(q.qids), sources(q))
	}
}

// The final quiz asks 3 per area, at least 10 and at most 40, with no repeats.
func TestQuizFinalSize(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	areas := quiz.Areas()
	for n, want := range map[int]int{1: 10, 2: 10, 5: 15, 20: 40} {
		q := h.startQuiz(tok, map[string]any{"scope": "final", "areas": areas[:n]})
		seen := map[string]bool{}
		for _, id := range q.qids {
			if seen[id] {
				t.Fatalf("%d areas: %s asked twice", n, id)
			}
			seen[id] = true
		}
		if len(q.qids) != want || q.passMark != quiz.PassMark(want) {
			t.Errorf("%d areas: %d questions, pass mark %d", n, len(q.qids), q.passMark)
		}
	}
}

// Re-seeding removes questions no longer in the bank; deleting the account removes attempts.
func TestQuizSeedAndAccountDelete(t *testing.T) {
	h := newHarness(t)
	h.exec(`INSERT INTO quiz_questions (id, areas, prompt, options, explain, source, updated_at) VALUES ('old', '["m1-u-turn"]', 'p', '["a","b","c","d"]', 'e', 's', now())`)
	n, err := h.s.SeedQuiz(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if got := h.count(`SELECT count(*) FROM quiz_questions`); got != n || h.count(`SELECT count(*) FROM quiz_questions WHERE id = 'old'`) != 0 {
		t.Fatalf("after seed: %d rows, bank %d", got, n)
	}
	tok := h.member("rider@example.com")
	h.startQuiz(tok, map[string]any{"scope": "m1-u-turn"})
	h.expect(h.do("DELETE", "/api/account/data", tok, nil), 204, "")
	if got := h.count(`SELECT count(*) FROM quiz_attempts`); got != 0 {
		t.Fatalf("attempts after delete = %d", got)
	}
	_ = fmt.Sprint
}

// Finished quizzes are kept (starting again only replaces an unfinished one) and listed by scope,
// newest first.
func TestQuizHistory(t *testing.T) {
	h := newHarness(t)
	tok := h.member("rider@example.com")
	take := func(scope string, right int) {
		q := h.startQuiz(tok, map[string]any{"scope": scope})
		for i, id := range q.qids {
			choice := quiz.Shown(q.id, id)
			if i >= right {
				choice = (choice + 1) % quiz.Options
			}
			h.expect(h.answer(tok, q.id, id, choice), 200, "")
		}
		h.clock.Advance(time.Minute)
	}
	take("m1-u-turn", 5)
	take("m1-u-turn", 10)
	take("m1-slalom", 10)
	h.startQuiz(tok, map[string]any{"scope": "m1-u-turn"}) // unfinished: not listed
	r := h.do("GET", "/api/quiz/attempts?scope=m1-u-turn", tok, nil)
	h.expect(r, 200, "")
	list := r.body["attempts"].([]any)
	if len(list) != 2 {
		t.Fatalf("attempts: %s", r.Body)
	}
	newest, oldest := list[0].(map[string]any), list[1].(map[string]any)
	if newest["score"] != float64(10) || newest["passed"] != true || newest["total"] != float64(10) || newest["finishedAt"] == nil {
		t.Fatalf("newest: %v", newest)
	}
	if oldest["score"] != float64(5) || oldest["passed"] != false {
		t.Fatalf("oldest: %v", oldest)
	}
	h.expect(h.do("GET", "/api/quiz/attempts?scope=nope", tok, nil), 400, "invalid_request")
	h.expect(h.do("GET", "/api/quiz/attempts?scope=m1-u-turn", "", nil), 401, "unauthenticated")
	other := h.do("GET", "/api/quiz/attempts?scope=m1-u-turn", h.member("other@example.com"), nil)
	h.expect(other, 200, "")
	if len(other.body["attempts"].([]any)) != 0 {
		t.Fatalf("another member sees: %s", other.Body)
	}
}
