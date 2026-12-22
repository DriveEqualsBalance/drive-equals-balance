package theory

import (
	"fmt"
	"math/rand/v2"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func fixture(perTopic int) []Question {
	var qs []Question
	for _, t := range Topics() {
		for i := range perTopic {
			qs = append(qs, Question{
				ID:      fmt.Sprintf("%s-%03d", t.ID, i),
				Topic:   t.ID,
				Prompt:  "Question " + t.ID,
				Options: []string{"Right", "Wrong one", "Wrong two", "Wrong three"},
				Explain: "Because.",
				Source:  "The Highway Code, rule 1",
			})
		}
	}
	return qs
}

func pool(qs []Question) map[string][]Question {
	p := map[string][]Question{}
	for _, q := range qs {
		p[q.Topic] = append(p[q.Topic], q)
	}
	return p
}

func TestTopics(t *testing.T) {
	want := []string{"alertness", "attitude", "safety-motorcycle", "safety-margins", "hazard-awareness",
		"vulnerable-road-users", "other-vehicles", "road-conditions", "motorway-rules", "rules-of-the-road",
		"signs", "documents", "incidents", "loading"}
	var got []string
	for _, tp := range Topics() {
		if strings.TrimSpace(tp.Title) == "" {
			t.Errorf("topic %q has no title", tp.ID)
		}
		got = append(got, tp.ID)
	}
	if !slices.Equal(got, want) {
		t.Fatalf("topics = %v, want %v", got, want)
	}
	if !IsTopic("signs") || IsTopic("final") {
		t.Fatal("IsTopic is wrong")
	}
}

func TestValidate(t *testing.T) {
	if err := Validate(fixture(20)); err != nil {
		t.Fatalf("valid bank: %v", err)
	}
	bad := map[string]func([]Question) []Question{
		"duplicate id":      func(qs []Question) []Question { qs[1].ID = qs[0].ID; return qs },
		"3 options":         func(qs []Question) []Question { qs[0].Options = qs[0].Options[:3]; return qs },
		"equal options":     func(qs []Question) []Question { qs[0].Options[1] = " right "; return qs },
		"unknown topic":     func(qs []Question) []Question { qs[0].Topic = "nope"; return qs },
		"no why":            func(qs []Question) []Question { qs[0].Explain = " "; return qs },
		"no src":            func(qs []Question) []Question { qs[0].Source = ""; return qs },
		"no prompt":         func(qs []Question) []Question { qs[0].Prompt = ""; return qs },
		"19 in a topic":     func(qs []Question) []Question { return qs[1:] },
		"sign with a slash": func(qs []Question) []Question { qs[0].Sign = "a/b.png"; qs[0].Alt = "A sign"; return qs },
		"sign with dots":    func(qs []Question) []Question { qs[0].Sign = "..png"; qs[0].Alt = "A sign"; return qs },
		"sign without alt":  func(qs []Question) []Question { qs[0].Sign = "616-no-entry.jpg"; return qs },
		"alt without sign":  func(qs []Question) []Question { qs[0].Alt = "A sign"; return qs },
		"41 in a topic": func(qs []Question) []Question {
			for i := range 21 {
				q := qs[0]
				q.ID = fmt.Sprintf("extra-%d", i)
				qs = append(qs, q)
			}
			return qs
		},
	}
	for name, change := range bad {
		if err := Validate(change(fixture(20))); err == nil {
			t.Errorf("%s: no error", name)
		}
	}
}

func TestDraw(t *testing.T) {
	qs := fixture(20)
	for seed := range uint64(20) {
		got := Draw(pool(qs), nil, rand.New(rand.NewPCG(seed, seed)))
		if len(got) != Size {
			t.Fatalf("drew %d, want %d", len(got), Size)
		}
		seen := map[string]bool{}
		per := map[string]int{}
		for _, q := range got {
			if seen[q.ID] {
				t.Fatalf("%s drawn twice", q.ID)
			}
			seen[q.ID] = true
			per[q.Topic]++
		}
		fours := 0
		for _, tp := range Topics() {
			switch per[tp.ID] {
			case 3:
			case 4:
				fours++
			default:
				t.Fatalf("topic %s has %d questions", tp.ID, per[tp.ID])
			}
		}
		if fours != 8 {
			t.Fatalf("%d topics have 4, want 8", fours)
		}
	}

	// Avoid 17 of alertness's 20: its picks come from the other 3 (it gets at most 4, so
	// with 3 left it may take one avoided question only when it gets 4).
	avoid := map[string]bool{}
	for i := range 17 {
		avoid[fmt.Sprintf("alertness-%03d", i)] = true
	}
	for seed := range uint64(20) {
		got := Draw(pool(qs), avoid, rand.New(rand.NewPCG(seed, 7)))
		fresh, n := 0, 0
		for _, q := range got {
			if q.Topic == "alertness" {
				n++
				if !avoid[q.ID] {
					fresh++
				}
			}
		}
		if fresh != 3 {
			t.Fatalf("alertness: %d fresh of %d, want all 3 fresh ones used", fresh, n)
		}
	}

	// Avoiding a whole topic still fills it.
	all := map[string]bool{}
	for i := range 20 {
		all[fmt.Sprintf("loading-%03d", i)] = true
	}
	got := Draw(pool(qs), all, rand.New(rand.NewPCG(1, 2)))
	if len(got) != Size {
		t.Fatalf("drew %d with a topic avoided, want %d", len(got), Size)
	}
}

func TestPresent(t *testing.T) {
	q := fixture(20)[0]
	a, b := Present("ta_1", q), Present("ta_1", q)
	if a.Options[a.Answer] != q.Options[0] {
		t.Fatalf("answer %d points at %q", a.Answer, a.Options[a.Answer])
	}
	if !slices.Equal(a.Options, b.Options) || a.Answer != b.Answer {
		t.Fatal("same attempt, different order")
	}
	sorted := slices.Sorted(slices.Values(a.Options))
	if !slices.Equal(sorted, slices.Sorted(slices.Values(q.Options))) {
		t.Fatalf("options %v aren't a permutation of %v", a.Options, q.Options)
	}
	q.Sign, q.Alt = "616-no-entry.jpg", "Red circle with a white bar"
	if s := Present("ta_1", q); s.Sign != q.Sign || s.Alt != q.Alt {
		t.Fatalf("Present lost the sign: %+v", s)
	}
	if a.ID != q.ID || a.Topic != q.Topic || a.Prompt != q.Prompt || a.Explain != q.Explain || a.Source != q.Source {
		t.Fatalf("Present lost fields: %+v", a)
	}
}

func TestMark(t *testing.T) {
	drawn := Draw(pool(fixture(20)), nil, rand.New(rand.NewPCG(3, 4)))
	shown := make([]Shown, len(drawn))
	answers := map[string]int{}
	for i, q := range drawn {
		shown[i] = Present("ta_x", q)
		switch {
		case i < 43:
			answers[q.ID] = shown[i].Answer
		case i < 49:
			answers[q.ID] = (shown[i].Answer + 1) % 4
		}
		// The 50th is unanswered.
	}
	score, topics := Mark(shown, answers)
	if score != 43 {
		t.Fatalf("score %d, want 43", score)
	}
	total, right := 0, 0
	var order []string
	for _, tp := range topics {
		total += tp.Total
		right += tp.Right
		order = append(order, tp.Topic)
	}
	if total != 50 || right != 43 {
		t.Fatalf("topics total %d right %d", total, right)
	}
	var want []string
	for _, tp := range Topics() {
		want = append(want, tp.ID)
	}
	if !slices.Equal(order, want) {
		t.Fatalf("topic order %v", order)
	}
}

// TestBank checks the real bank: it loads, every topic is in range, ids follow their file's
// prefix and every sign image exists.
func TestBank(t *testing.T) {
	bank, err := Bank()
	if err != nil {
		t.Fatal(err)
	}
	prefix := map[string]string{}
	for _, q := range bank {
		p, num, ok := strings.Cut(q.ID, "-")
		if !ok || len(num) != 3 || strings.Trim(num, "0123456789") != "" {
			t.Errorf("%s: id isn't <prefix>-NNN", q.ID)
		}
		if was, ok := prefix[q.Topic]; ok && was != p {
			t.Errorf("%s: topic %s uses prefix %s elsewhere", q.ID, q.Topic, was)
		}
		prefix[q.Topic] = p
		if q.Sign != "" {
			if _, err := os.Stat(filepath.Join("..", "..", "..", "public", "theory", "signs", q.Sign)); err != nil {
				t.Errorf("%s: sign image %s: %v", q.ID, q.Sign, err)
			}
		}
	}
}
