package theory

import "testing"

func TestQuizOutcome(t *testing.T) {
	for _, c := range []struct {
		score, answered int
		passed, failed  bool
	}{
		{0, 0, false, false},
		{5, 5, false, false},
		{4, 5, false, false}, // one wrong: 9 still possible
		{3, 5, false, true},  // two wrong: can't pass
		{9, 10, true, false},
		{8, 10, false, true},
		{10, 10, true, false},
	} {
		p, f := QuizOutcome(c.score, c.answered)
		if p != c.passed || f != c.failed {
			t.Errorf("QuizOutcome(%d, %d) = %v, %v; want %v, %v", c.score, c.answered, p, f, c.passed, c.failed)
		}
	}
}

func TestStreak(t *testing.T) {
	for _, c := range []struct {
		in   []bool
		want int
	}{
		{nil, 0},
		{[]bool{false, true, true}, 0},
		{[]bool{true, true, false, true}, 2},
		{[]bool{true, true, true}, 3},
	} {
		if got := Streak(c.in); got != c.want {
			t.Errorf("Streak(%v) = %d, want %d", c.in, got, c.want)
		}
	}
}
