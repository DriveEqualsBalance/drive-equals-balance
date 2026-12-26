package quiz

import (
	"fmt"
	"math/rand/v2"
	"os"
	"regexp"
	"slices"
	"testing"
)

func TestBankIsValid(t *testing.T) {
	qs, err := Bank()
	if err != nil {
		t.Fatal(err)
	}
	// Written with the right answer first; make sure nobody "helpfully" sorted them.
	for _, q := range qs {
		if q.Options[0] == "" {
			t.Fatalf("%s: empty correct answer", q.ID)
		}
	}
	t.Logf("%d questions", len(qs))
}

// areas.json must list exactly the site's report items, in order.
func TestAreasMatchSite(t *testing.T) {
	src, err := os.ReadFile("../../../src/lib/test-feedback-data.js")
	if err != nil {
		t.Skip("site source not available:", err)
	}
	var want []string
	for _, m := range regexp.MustCompile(`id: '(m[12]-[a-z0-9-]+)'`).FindAllStringSubmatch(string(src), -1) {
		want = append(want, m[1])
	}
	if got := Areas(); !slices.Equal(got, want) {
		t.Fatalf("areas.json = %v\nsite = %v", got, want)
	}
}

func TestValidateRejects(t *testing.T) {
	good := func(id string, areas ...string) Question {
		return Question{ID: id, Areas: areas, Prompt: "p", Options: []string{"a", "b", "c", "d"}, Explain: "e", Source: "s"}
	}
	many := func(area string, n int) []Question {
		var qs []Question
		for i := range n {
			qs = append(qs, good(fmt.Sprintf("%s-%d", area, i), area))
		}
		return qs
	}
	if err := Validate(many("x", 20), []string{"x"}); err != nil {
		t.Fatalf("20 good questions: %v", err)
	}
	cases := map[string][]Question{
		"too few":       many("x", 19),
		"too many":      many("x", 51),
		"unknown area":  append(many("x", 20), good("y-1", "y")),
		"duplicate id":  append(many("x", 20), good("x-0", "x")),
		"three options": append(many("x", 20), Question{ID: "z", Areas: []string{"x"}, Prompt: "p", Options: []string{"a", "b", "c"}, Explain: "e", Source: "s"}),
		"same option":   append(many("x", 20), Question{ID: "z", Areas: []string{"x"}, Prompt: "p", Options: []string{"a", "b", "c", "A"}, Explain: "e", Source: "s"}),
		"no source":     append(many("x", 20), Question{ID: "z", Areas: []string{"x"}, Prompt: "p", Options: []string{"a", "b", "c", "d"}, Explain: "e"}),
	}
	for name, qs := range cases {
		if err := Validate(qs, []string{"x"}); err == nil {
			t.Errorf("%s: no error", name)
		}
	}
}

func TestFinalSize(t *testing.T) {
	for n, want := range map[int]int{1: 10, 3: 10, 4: 12, 13: 39, 14: 40, 59: 40} {
		if got := FinalSize(n); got != want {
			t.Errorf("FinalSize(%d) = %d, want %d", n, got, want)
		}
	}
}

func TestPassMark(t *testing.T) {
	for n, want := range map[int]int{10: 8, 12: 10, 39: 32, 40: 32} {
		if got := PassMark(n); got != want {
			t.Errorf("PassMark(%d) = %d, want %d", n, got, want)
		}
	}
}

func TestShuffleIsStablePermutation(t *testing.T) {
	a := Shuffle("attempt-1", "q-1", Options)
	if !slices.Equal(a, Shuffle("attempt-1", "q-1", Options)) {
		t.Fatal("not stable")
	}
	sorted := slices.Sorted(slices.Values(a))
	if !slices.Equal(sorted, []int{0, 1, 2, 3}) {
		t.Fatalf("not a permutation: %v", a)
	}
	// Across many attempts the right answer lands in every position.
	at := map[int]int{}
	for i := range 400 {
		at[Shown(fmt.Sprint("attempt-", i), "q-1")]++
	}
	for pos := range Options {
		if at[pos] < 60 {
			t.Errorf("right answer shown at %d only %d times in 400", pos, at[pos])
		}
	}
}

func TestDrawRoundRobinNoRepeats(t *testing.T) {
	pool := map[string][]Question{}
	shared := Question{ID: "shared", Areas: []string{"a", "b"}}
	for _, area := range []string{"a", "b", "c"} {
		for i := range 20 {
			pool[area] = append(pool[area], Question{ID: fmt.Sprintf("%s-%d", area, i), Areas: []string{area}})
		}
	}
	pool["a"] = append(pool["a"], shared)
	pool["b"] = append(pool["b"], shared)
	rng := rand.New(rand.NewPCG(1, 2))

	one := Draw(pool, []string{"a"}, 10, rng)
	if len(one) != 10 {
		t.Fatalf("one area: %d questions", len(one))
	}
	for i := range 50 {
		got := Draw(pool, []string{"a", "b", "c"}, 10, rand.New(rand.NewPCG(uint64(i), 7)))
		ids := map[string]bool{}
		areas := map[string]int{}
		for _, q := range got {
			if ids[q.ID] {
				t.Fatalf("repeat %s", q.ID)
			}
			ids[q.ID] = true
			for _, a := range q.Areas {
				areas[a]++
			}
		}
		if len(got) != 10 || areas["a"] < 3 || areas["b"] < 3 || areas["c"] < 3 {
			t.Fatalf("draw %d: %d questions, per area %v", i, len(got), areas)
		}
	}
	if got := Draw(pool, []string{"c"}, 30, rng); len(got) != 20 {
		t.Fatalf("pool of 20 gave %d", len(got))
	}
}

// Every area the CBT course teaches has enough questions in its set, none from the tests' sources,
// and none of the questions written for CBT reach the other quizzes.
func TestCBTSet(t *testing.T) {
	src, err := os.ReadFile("../../../src/lib/courses-cbt.js")
	if err != nil {
		t.Skip("site source not available:", err)
	}
	qs, err := Bank()
	if err != nil {
		t.Fatal(err)
	}
	cbt, rest := Pool(qs, SetCBT), Pool(qs, "")
	areas := regexp.MustCompile(`area\(\s*'(m[12]-[a-z0-9-]+)'`).FindAllStringSubmatch(string(src), -1)
	if len(areas) != 31 {
		t.Fatalf("found %d area lessons in the CBT course, want 31", len(areas))
	}
	test := regexp.MustCompile(`(?i)\b(DT1|DL25|examiners?|module [12]|mod [12]|riding faults?|serious fault|test report)\b`)
	for _, m := range areas {
		if n := len(cbt[m[1]]); n < MinPerCBTArea {
			t.Errorf("%s has %d CBT questions, want at least %d", m[1], n, MinPerCBTArea)
		}
		for _, q := range cbt[m[1]] {
			for _, text := range append([]string{q.Prompt, q.Explain, q.Source}, q.Options...) {
				if test.MatchString(text) {
					t.Errorf("%s (%s) mentions the tests: %q", q.ID, m[1], text)
				}
			}
		}
	}
	for area, list := range rest {
		for _, q := range list {
			if q.Source == sourceCBTSyllabus || q.Source == sourceATBManual {
				t.Errorf("%s: CBT question %s is in the ordinary set", area, q.ID)
			}
		}
	}
	if IsSet("nope") || !IsSet("") || !IsSet(SetCBT) {
		t.Error("IsSet")
	}
}
