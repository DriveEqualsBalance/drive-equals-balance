// Package content holds the tier rules, the seeded catalogue and the Markdown pipeline
// (goldmark with raw HTML off, then bluemonday).
package content

import (
	"bytes"
	"strings"

	"github.com/microcosm-cc/bluemonday"
	"github.com/yuin/goldmark"
)

// Tiers in ascending order of access. An unknown tier ranks 0 and grants nothing.
var tierRank = map[string]int{"member": 1, "premium": 2}

// Rank returns a tier's rank, 0 if unknown.
func Rank(tier string) int { return tierRank[tier] }

// CanAccess reports whether a user whose best active tier is userTier may open content that
// needs requiredTier. An unknown tier on either side denies.
func CanAccess(userTier, requiredTier string) bool {
	need := Rank(requiredTier)
	return need > 0 && Rank(userTier) >= need
}

// BestTier returns the highest-ranked known tier in tiers, or "".
func BestTier(tiers []string) string {
	best := ""
	for _, t := range tiers {
		if Rank(t) > Rank(best) {
			best = t
		}
	}
	return best
}

var (
	md        = goldmark.New() // raw HTML is off by default (html.WithUnsafe not set)
	sanitiser = bluemonday.UGCPolicy()
)

// RenderMarkdown turns Markdown into sanitised HTML.
func RenderMarkdown(src string) (string, error) {
	var buf bytes.Buffer
	if err := md.Convert([]byte(src), &buf); err != nil {
		return "", err
	}
	return strings.TrimSpace(sanitiser.Sanitize(buf.String())), nil
}

// Item is one catalogue entry as seeded.
type Item struct {
	Slug         string
	Title        string
	Summary      string
	Kind         string // article | video | download
	RequiredTier string // member | premium
	BodyMarkdown string // articles only
	SortOrder    int
}

// Seed is the local v1 catalogue: three articles, a video and a download placeholder (media is
// deferred, so they report available: false), and one premium article for the 403 path.
var Seed = []Item{
	{
		Slug: "roundabouts-101", Title: "Roundabouts 101", Kind: "article", RequiredTier: "member", SortOrder: 10,
		Summary: "Lane choice, signalling and positioning on UK roundabouts, step by step.",
		BodyMarkdown: `Roundabouts are where most test faults cluster. This guide breaks them into three decisions.

## 1. Lane choice
- **Left** (12 o'clock or earlier): approach in the left lane unless signs say otherwise.
- **Right** (after 12 o'clock): approach in the right lane and signal right.

## 2. Signalling
Signal left as you pass the exit *before* the one you want.

## 3. Positioning
Hold a dominant position so drivers can't squeeze past on the exit.

> Look, assess, decide, act: every time.`,
	},
	{
		Slug: "slow-control", Title: "Slow control without the wobble", Kind: "article", RequiredTier: "member", SortOrder: 20,
		Summary: "Clutch, rear brake and where to look for the Module 1 slow ride and U-turn.",
		BodyMarkdown: `Slow control is mostly about three things:

1. **Clutch** in the friction zone, not fully out.
2. A touch of **rear brake** to steady the bike.
3. **Eyes up**: look where you want to go, never at the front wheel.

Practise in a car park with two markers, 6 metres apart.`,
	},
	{
		Slug: "test-route-breakdown", Title: "Test-route breakdown: what examiners watch", Kind: "article", RequiredTier: "member", SortOrder: 30,
		Summary: "The usual hazards on Module 2 routes and how to show the examiner you've seen them.",
		BodyMarkdown: `Examiners want to *see* observation. Make lifesavers obvious, and keep your speed honest in 20 and 30 zones.

- Pedestrian crossings: cover the brake.
- Parked cars: give a door's width.
- Junctions: position early, signal in good time.`,
	},
	{
		Slug: "emergency-stop-drill", Title: "Emergency stop drill (video)", Kind: "video", RequiredTier: "member", SortOrder: 40,
		Summary: "A full-speed emergency stop, filmed from three angles, with commentary.",
	},
	{
		Slug: "practice-planner-pdf", Title: "Practice planner (PDF)", Kind: "download", RequiredTier: "member", SortOrder: 50,
		Summary: "A printable weekly planner for Module 1 and Module 2 practice.",
	},
	{
		Slug: "advanced-cornering", Title: "Advanced cornering masterclass", Kind: "article", RequiredTier: "premium", SortOrder: 60,
		Summary:      "Limit points, counter-steering and road positioning for bends. Premium.",
		BodyMarkdown: `Use the **limit point** to judge a bend: if it moves away, you can accelerate; if it comes towards you, slow down.`,
	},
}
