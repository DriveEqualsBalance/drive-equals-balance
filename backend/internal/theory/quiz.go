package theory

const (
	// QuizSize is how many questions a topic quiz asks.
	QuizSize = 10
	// QuizPassMark is how many of them must be right to pass: 90%, near the test's 43 of 50 (86%).
	QuizPassMark = 9
	// ProficientRun is how many topic quizzes passed in a row make a member proficient in a topic.
	ProficientRun = 10
)

// QuizOutcome is where a topic quiz stands after `answered` answers, `score` of them right:
// passed once finished with at least QuizPassMark right; failed as soon as it can't be passed.
func QuizOutcome(score, answered int) (passed, failed bool) {
	finished := answered >= QuizSize
	return finished && score >= QuizPassMark, answered-score > QuizSize-QuizPassMark
}

// Streak is how many quizzes were passed in a row, counting back from the newest (passed[0]).
func Streak(passed []bool) int {
	n := 0
	for _, p := range passed {
		if !p {
			break
		}
		n++
	}
	return n
}
