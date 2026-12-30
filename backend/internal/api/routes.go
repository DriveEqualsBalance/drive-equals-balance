// Package api holds what the real server and the stub share: the route table (the only place
// routes are declared), the deny-by-default middleware and the JSON/error helpers.
//
// The contract is docs/specs/members-api.md. Adding a route means adding a method to Endpoints
// and a row to Routes; making it public also needs a row in public_routes.go.
package api

import "net/http"

// Access says what a route needs before its handler runs. The zero value is Session, so a route
// is only public if someone writes Access: Public (and lists it in public_routes.go).
type Access int

const (
	// Session: a verified Neon Auth token is required (401 unauthenticated otherwise).
	Session Access = iota
	// Public: anyone may call it. Must also be listed in PublicRoutes.
	Public
	// Cron: only Vercel's scheduler, which sends "Authorization: Bearer <CRON_SECRET>". Member
	// tokens don't count; without the token the answer is the same 401 as an unknown route.
	Cron
)

func (a Access) String() string {
	switch a {
	case Public:
		return "public"
	case Cron:
		return "cron"
	default:
		return "session"
	}
}

// Route is one row of the table. Example is a concrete path for tests when Path has wildcards.
type Route struct {
	Method  string
	Path    string
	Access  Access
	Example string
	Handler http.HandlerFunc
}

// Key is the ServeMux pattern, e.g. "GET /api/health".
func (r Route) Key() string { return r.Method + " " + r.Path }

// Endpoints is implemented by the real server (internal/server) and the stub (internal/stub), so
// the compiler checks that both serve every route in the contract.
type Endpoints interface {
	Health(http.ResponseWriter, *http.Request)
	Me(http.ResponseWriter, *http.Request)
	NeonWebhook(http.ResponseWriter, *http.Request)
	DeleteAccountData(http.ResponseWriter, *http.Request)
	ListContent(http.ResponseWriter, *http.Request)
	GetContent(http.ResponseWriter, *http.Request)
	PutProgress(http.ResponseWriter, *http.Request)
	GetPassPlan(http.ResponseWriter, *http.Request)
	PutPassPlan(http.ResponseWriter, *http.Request)
	StartQuiz(http.ResponseWriter, *http.Request)
	AnswerQuiz(http.ResponseWriter, *http.Request)
	StartTheory(http.ResponseWriter, *http.Request)
	CurrentTheory(http.ResponseWriter, *http.Request)
	LatestTheory(http.ResponseWriter, *http.Request)
	SaveTheoryAnswer(http.ResponseWriter, *http.Request)
	FinishTheory(http.ResponseWriter, *http.Request)
	StudyTheory(http.ResponseWriter, *http.Request)
	QuizHistory(http.ResponseWriter, *http.Request)
	StartTopicQuiz(http.ResponseWriter, *http.Request)
	AnswerTopicQuiz(http.ResponseWriter, *http.Request)
	TheoryProgress(http.ResponseWriter, *http.Request)
	GetTheory(http.ResponseWriter, *http.Request)
	CbtProgress(http.ResponseWriter, *http.Request)
	ExploreCbt(http.ResponseWriter, *http.Request)
	StartCbtRound(http.ResponseWriter, *http.Request)
	AnswerCbt(http.ResponseWriter, *http.Request)
	ScheduledCleanup(http.ResponseWriter, *http.Request)
}

// Routes is the route table (docs/specs/members-api.md, "v2 (Neon Auth)"). Paths have no trailing slash.
func Routes(e Endpoints) []Route {
	return []Route{
		{Method: "GET", Path: "/api/health", Access: Public, Handler: e.Health},
		{Method: "GET", Path: "/api/me", Access: Public, Handler: e.Me},
		// Neon Auth's webhooks (all event types, one URL). Public to the router: the handler checks
		// Neon's signature. Called server to server, so it is also in SignedWebhooks.
		{Method: "POST", Path: "/api/webhooks/neon", Access: Public, Handler: e.NeonWebhook},

		{Method: "DELETE", Path: "/api/account/data", Access: Session, Handler: e.DeleteAccountData},

		{Method: "GET", Path: "/api/content", Access: Session, Handler: e.ListContent},
		{Method: "GET", Path: "/api/content/{slug}", Access: Session, Example: "/api/content/roundabouts-101", Handler: e.GetContent},
		{Method: "PUT", Path: "/api/progress/{slug}", Access: Session, Example: "/api/progress/roundabouts-101", Handler: e.PutProgress},

		// The member's saved Pass Plan (/pass-plan/): planner state and ticked videos and guidance.
		{Method: "GET", Path: "/api/pass-plan", Access: Session, Handler: e.GetPassPlan},
		{Method: "PUT", Path: "/api/pass-plan", Access: Session, Handler: e.PutPassPlan},

		// Pass Plan quizzes: start one (questions without answers), then answer one question at a time.
		{Method: "POST", Path: "/api/quiz/attempts", Access: Session, Handler: e.StartQuiz},
		{Method: "POST", Path: "/api/quiz/attempts/{id}/answers", Access: Session, Example: "/api/quiz/attempts/qa_example/answers", Handler: e.AnswerQuiz},
		{Method: "GET", Path: "/api/quiz/attempts", Access: Session, Example: "/api/quiz/attempts?scope=m1-u-turn", Handler: e.QuizHistory},

		// Practice theory test: start one (questions without answers), save answers and flags as the
		// member goes, resume after a reload, finish (marks it), and fetch the latest result.
		{Method: "POST", Path: "/api/theory/attempts", Access: Session, Handler: e.StartTheory},
		{Method: "GET", Path: "/api/theory/attempts/current", Access: Session, Handler: e.CurrentTheory},
		{Method: "GET", Path: "/api/theory/attempts/latest", Access: Session, Handler: e.LatestTheory},
		{Method: "GET", Path: "/api/theory/attempts/{id}", Access: Session, Example: "/api/theory/attempts/ta_example", Handler: e.GetTheory},
		{Method: "PUT", Path: "/api/theory/attempts/{id}/answers/{question}", Access: Session, Example: "/api/theory/attempts/ta_example/answers/alt-001", Handler: e.SaveTheoryAnswer},
		{Method: "POST", Path: "/api/theory/attempts/{id}/finish", Access: Session, Example: "/api/theory/attempts/ta_example/finish", Handler: e.FinishTheory},
		// Study one topic: all its questions with answers, for practice with instant feedback.
		{Method: "GET", Path: "/api/theory/topics/{topic}", Access: Session, Example: "/api/theory/topics/signs", Handler: e.StudyTheory},
		{Method: "POST", Path: "/api/theory/quizzes", Access: Session, Handler: e.StartTopicQuiz},
		{Method: "POST", Path: "/api/theory/quizzes/{id}/answers", Access: Session, Example: "/api/theory/quizzes/tq_example/answers", Handler: e.AnswerTopicQuiz},
		{Method: "GET", Path: "/api/theory/progress", Access: Session, Handler: e.TheoryProgress},

		// The CBT course's interactive lessons: a framework of its own (internal/cbt), sharing no
		// records with the Pass Plan's quizzes or the theory test.
		{Method: "GET", Path: "/api/cbt/progress", Access: Session, Handler: e.CbtProgress},
		{Method: "PUT", Path: "/api/cbt/explored/{objective}", Access: Session, Example: "/api/cbt/explored/CBT-B1-CLUTCH-001", Handler: e.ExploreCbt},
		{Method: "POST", Path: "/api/cbt/rounds", Access: Session, Handler: e.StartCbtRound},
		{Method: "POST", Path: "/api/cbt/rounds/{id}/answers", Access: Session, Example: "/api/cbt/rounds/cr_example/answers", Handler: e.AnswerCbt},

		// GET because that's what the scheduler sends without an Origin header; the bearer token,
		// not the method, is what protects it.
		{Method: "GET", Path: "/api/internal/cleanup", Access: Cron, Handler: e.ScheduledCleanup},
	}
}
