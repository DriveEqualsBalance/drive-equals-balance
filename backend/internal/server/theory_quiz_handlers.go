package server

import (
	"errors"
	"maps"
	"math/rand/v2"
	"net/http"
	"slices"

	"entgo.io/ent/dialect/sql"

	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/quizattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryattempt"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryquestion"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/ent/theoryquiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/api"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/quiz"
	"github.com/DriveEqualsBalance/drive-equals-balance/backend/internal/theory"
)

// quizzesListed is how many of a topic's newest quizzes GET /api/theory/progress lists, and how
// many finished practice tests (and Pass Plan quizzes per scope) the history lists show.
const (
	quizzesListed = 20
	testsListed   = 50
)

func topicTitle(topic string) string {
	for _, t := range theory.Topics() {
		if t.ID == topic {
			return t.Title
		}
	}
	return ""
}

// StartTopicQuiz is POST /api/theory/quizzes {"topic": id}: 10 random questions from the topic,
// options shuffled, no answers. It replaces the member's unfinished quiz on the topic if that one
// could still be passed; one that can't is kept, as a fail. 404 for an unknown topic, 503
// theory_unavailable before the bank is seeded.
func (s *Server) StartTopicQuiz(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	var in struct {
		Topic string `json:"topic"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	title := topicTitle(in.Topic)
	if title == "" {
		api.NotFound(w)
		return
	}
	ctx := r.Context()
	rows, err := s.ent.TheoryQuestion.Query().Where(theoryquestion.Topic(in.Topic)).All(ctx)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	if len(rows) < theory.QuizSize {
		api.WriteError(w, http.StatusServiceUnavailable, "theory_unavailable", nil)
		return
	}
	rand.Shuffle(len(rows), func(i, j int) { rows[i], rows[j] = rows[j], rows[i] })
	id := newID("tq")
	shown := make([]theory.Shown, theory.QuizSize)
	for i, row := range rows[:theory.QuizSize] {
		shown[i] = theory.Present(id, toTheoryQuestion(row))
	}
	err = s.withTx(ctx, func(tx *ent.Tx) error {
		open, err := tx.TheoryQuiz.Query().
			Where(theoryquiz.UserID(p.UserID), theoryquiz.Topic(in.Topic), theoryquiz.FinishedAtIsNil()).
			// Locked, so an answer being marked in another tab finishes first and is read as it is
			// then: a quiz just finished or failed is never taken for one that could still pass.
			ForUpdate().Select(theoryquiz.FieldID, theoryquiz.FieldAnswers, theoryquiz.FieldScore).All(ctx)
		if err != nil {
			return err
		}
		var replace []string
		for _, q := range open {
			if _, failed := theory.QuizOutcome(q.Score, len(q.Answers)); !failed {
				replace = append(replace, q.ID)
			}
		}
		if len(replace) > 0 {
			if _, err := tx.TheoryQuiz.Delete().Where(theoryquiz.IDIn(replace...), theoryquiz.FinishedAtIsNil()).Exec(ctx); err != nil {
				return err
			}
		}
		return tx.TheoryQuiz.Create().SetID(id).SetUserID(p.UserID).SetTopic(in.Topic).
			SetQuestions(shown).SetAnswers(map[string]int{}).SetStartedAt(s.now()).Exec(ctx)
	})
	if err != nil {
		s.fail(w, r, err)
		return
	}
	api.WriteJSON(w, http.StatusCreated, api.TheoryQuiz{ID: id, Topic: in.Topic, Title: title,
		PassMark: theory.QuizPassMark, Questions: theoryQuestions(shown)})
}

// AnswerTopicQuiz is POST /api/theory/quizzes/{id}/answers {"question", "choice"}: marks one
// answer (the choice as shown) and says which was right and why. Each question is answered once.
func (s *Server) AnswerTopicQuiz(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	var in struct {
		Question string `json:"question"`
		Choice   *int   `json:"choice"`
	}
	if !api.DecodeJSON(w, r, &in) {
		return
	}
	if in.Choice == nil || *in.Choice < 0 || *in.Choice >= quiz.Options {
		api.InvalidRequest(w)
		return
	}
	ctx := r.Context()
	var out api.QuizResult
	err := s.withTx(ctx, func(tx *ent.Tx) error {
		q, err := tx.TheoryQuiz.Query().
			Where(theoryquiz.ID(r.PathValue("id")), theoryquiz.UserID(p.UserID)).ForUpdate().Only(ctx)
		if err != nil {
			return err
		}
		i := slices.IndexFunc(q.Questions, func(x theory.Shown) bool { return x.ID == in.Question })
		if i < 0 {
			return errBadQuestion
		}
		if _, done := q.Answers[in.Question]; done {
			return errAnswered
		}
		asked := q.Questions[i]
		answers := maps.Clone(q.Answers)
		if answers == nil {
			answers = map[string]int{}
		}
		answers[in.Question] = *in.Choice
		score := q.Score
		if *in.Choice == asked.Answer {
			score++
		}
		upd := tx.TheoryQuiz.UpdateOne(q).SetAnswers(answers).SetScore(score)
		finished := len(answers) == len(q.Questions)
		if finished {
			upd.SetFinishedAt(s.now())
		}
		if err := upd.Exec(ctx); err != nil {
			return err
		}
		passed, _ := theory.QuizOutcome(score, len(answers))
		out = api.QuizResult{Correct: *in.Choice == asked.Answer, Answer: asked.Answer, Explain: asked.Explain,
			Source: asked.Source, Score: score, Answered: len(answers), Total: len(q.Questions), Finished: finished, Passed: passed}
		return nil
	})
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case errors.Is(err, errBadQuestion):
		api.InvalidRequest(w)
	case errors.Is(err, errAnswered):
		api.WriteError(w, http.StatusConflict, "already_answered", nil)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.WriteJSON(w, http.StatusOK, out)
	}
}

// TheoryProgress is GET /api/theory/progress: every topic with the member's run of passed quizzes
// and their newest quizzes, and their finished practice tests, newest first.
func (s *Server) TheoryProgress(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	quizzes, err := s.ent.TheoryQuiz.Query().Where(theoryquiz.UserID(p.UserID)).
		Order(theoryquiz.ByStartedAt(sql.OrderDesc()), theoryquiz.ByID(sql.OrderDesc())).
		Select(theoryquiz.FieldID, theoryquiz.FieldTopic, theoryquiz.FieldAnswers, theoryquiz.FieldScore,
			theoryquiz.FieldStartedAt, theoryquiz.FieldFinishedAt).All(ctx)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	tests, err := s.ent.TheoryAttempt.Query().
		Where(theoryattempt.UserID(p.UserID), theoryattempt.FinishedAtNotNil()).
		Order(theoryattempt.ByFinishedAt(sql.OrderDesc())).Limit(testsListed).
		Select(theoryattempt.FieldID, theoryattempt.FieldScore, theoryattempt.FieldDeadline, theoryattempt.FieldFinishedAt).All(ctx)
	if err != nil {
		s.fail(w, r, err)
		return
	}
	byTopic := map[string][]api.QuizSummary{}
	for _, q := range quizzes {
		passed, failed := theory.QuizOutcome(q.Score, len(q.Answers))
		if q.FinishedAt == nil && !failed {
			continue // still being taken: neither a pass nor a fail yet
		}
		byTopic[q.Topic] = append(byTopic[q.Topic], api.QuizSummary{ID: q.ID, Score: q.Score, Total: theory.QuizSize,
			Answered: len(q.Answers), Passed: passed, Finished: q.FinishedAt != nil, StartedAt: q.StartedAt, FinishedAt: q.FinishedAt})
	}
	out := api.TheoryProgress{Topics: []api.TheoryTopicProgress{}, Tests: []api.TheoryTestSummary{}}
	for _, t := range theory.Topics() {
		list := byTopic[t.ID]
		results := make([]bool, len(list))
		passes := 0
		for i, q := range list {
			results[i] = q.Passed
			if q.Passed {
				passes++
			}
		}
		streak := theory.Streak(results)
		shown := list[:min(len(list), quizzesListed)]
		if shown == nil {
			shown = []api.QuizSummary{}
		}
		out.Topics = append(out.Topics, api.TheoryTopicProgress{Topic: t.ID, Title: t.Title, Streak: streak,
			Target: theory.ProficientRun, Proficient: streak >= theory.ProficientRun, Taken: len(list), Passed: passes, Quizzes: shown})
	}
	for _, a := range tests {
		out.Tests = append(out.Tests, api.TheoryTestSummary{ID: a.ID, Score: a.Score, Total: theory.Size,
			Passed: a.Score >= theory.PassMark, TimedOut: !a.FinishedAt.Before(a.Deadline), FinishedAt: *a.FinishedAt})
	}
	api.WriteJSON(w, http.StatusOK, out)
}

// GetTheory is GET /api/theory/attempts/{id}: one of the member's finished tests, as at the end.
// 404 for an unfinished test or someone else's.
func (s *Server) GetTheory(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	a, err := s.ent.TheoryAttempt.Query().Where(theoryattempt.ID(r.PathValue("id")),
		theoryattempt.UserID(p.UserID), theoryattempt.FinishedAtNotNil()).Only(r.Context())
	switch {
	case ent.IsNotFound(err):
		api.NotFound(w)
	case err != nil:
		s.fail(w, r, err)
	default:
		api.WriteJSON(w, http.StatusOK, theoryResult(a))
	}
}

// QuizHistory is GET /api/quiz/attempts?scope=<area id or final>: the member's finished Pass Plan
// quizzes at that scope, newest first.
func (s *Server) QuizHistory(w http.ResponseWriter, r *http.Request) {
	p, ok := api.MustUser(w, r)
	if !ok {
		return
	}
	scope := r.URL.Query().Get("scope")
	if scope != quiz.Final && !quiz.IsArea(scope) {
		api.InvalidRequest(w)
		return
	}
	rows, err := s.ent.QuizAttempt.Query().
		Where(quizattempt.UserID(p.UserID), quizattempt.Scope(scope), quizattempt.FinishedAtNotNil()).
		Order(quizattempt.ByFinishedAt(sql.OrderDesc())).Limit(testsListed).All(r.Context())
	if err != nil {
		s.fail(w, r, err)
		return
	}
	out := api.QuizHistory{Attempts: make([]api.QuizSummary, len(rows))}
	for i, a := range rows {
		n := len(a.Questions)
		out.Attempts[i] = api.QuizSummary{ID: a.ID, Score: a.Score, Total: n, Answered: len(a.Answers),
			Passed: a.Score >= quiz.PassMark(n), Finished: true, StartedAt: a.CreatedAt, FinishedAt: a.FinishedAt}
	}
	api.WriteJSON(w, http.StatusOK, out)
}
