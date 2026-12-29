// Form suggestions for the 3D coach character, all in one place for review.
//
// For each move:
//   tips     - short speech bubbles (at most 8 words), one per rep, in order.
//              at: when in the rep it appears (0 = start pose, 0.5 = the other end).
//              part: the body part it points at (head, neck, hip, lElbow, lHand, lKnee, lFoot).
//              kind: "do" (what to do), "mistake" (what to avoid) or "breathe".
//              cue: optional AI Spotter cue key; that line is spoken in the selected coach and language.
//   mistake  - the most common mistake, shown with the ✓ correct / ✗ wrong comparison.
//              pose(end) returns the wrong version of the move's end pose.
//   gentler  - a safer variation when the user's injuries or health-report rules mention a match.
(() => {
  const at = (p, changes) => ({ ...p, ...changes });

  window.AkhadaCoachTips = {
    squat: {
      tips: [
        { at: 0.05, part: "hip", kind: "do", text: "Push your hips back first" },
        { at: 0.35, part: "lKnee", kind: "do", text: "Knees follow your toes", cue: "knees_out" },
        { at: 0.4, part: "neck", kind: "breathe", text: "Breathe in on the way down" },
        { at: 0.6, part: "lFoot", kind: "do", text: "Drive up through your heels" },
        { at: 0.7, part: "neck", kind: "breathe", text: "Breathe out as you stand" },
        { at: 0.4, part: "neck", kind: "mistake", text: "Don't let your chest drop", cue: "back_straight" },
      ],
      mistake: {
        title: "Chest drops, knees shoot forward",
        fix: "Keep your chest up, sit back",
        part: "neck", cue: "back_straight",
        pose: (end) => at(end, { head: [134, 96], neck: [120, 104], hip: [88, 140], lKnee: [134, 148], rKnee: [134, 148],
          lElbow: [134, 118], lHand: [150, 128], rElbow: [134, 118], rHand: [150, 128] }),
      },
      gentler: [{ when: /knee|hip|joint|back|balance|dizz|bp|blood pressure|vertigo/i, move: "sitstand",
        note: "Gentler for your knees: sit to a chair" }],
    },

    sitstand: {
      tips: [
        { at: 0.05, part: "lFoot", kind: "do", text: "Feet flat, hip-width apart" },
        { at: 0.3, part: "neck", kind: "breathe", text: "Breathe out as you stand" },
        { at: 0.6, part: "hip", kind: "do", text: "Sit back slowly, don't drop" },
      ],
      mistake: {
        title: "Dropping onto the chair",
        fix: "Lower slowly, control the sit",
        part: "hip", cue: "slow_down",
        pose: (end) => end,
      },
    },

    curl: {
      tips: [
        { at: 0.05, part: "lElbow", kind: "do", text: "Pin your elbows to your sides" },
        { at: 0.3, part: "neck", kind: "breathe", text: "Breathe out as you curl" },
        { at: 0.5, part: "lHand", kind: "do", text: "Squeeze at the top" },
        { at: 0.7, part: "lHand", kind: "do", text: "Lower slowly, all the way", cue: "full_range" },
        { at: 0.3, part: "hip", kind: "mistake", text: "No swinging, keep your body still", cue: "slow_down" },
      ],
      mistake: {
        title: "Swinging and leaning back",
        fix: "Stand still, only your forearms move",
        part: "hip", cue: "slow_down",
        pose: (end) => at(end, { head: [88, 42], neck: [93, 62], lElbow: [114, 76], lHand: [124, 52], rElbow: [114, 76], rHand: [124, 52] }),
      },
      gentler: [{ when: /wrist|elbow|tennis elbow|shoulder/i, move: "curl", note: "Go light and slow for your joints" }],
    },

    pulldown: {
      tips: [
        { at: 0.05, part: "lHand", kind: "do", text: "Grip a little wider than shoulders" },
        { at: 0.3, part: "lElbow", kind: "do", text: "Pull elbows down to your ribs" },
        { at: 0.4, part: "neck", kind: "breathe", text: "Breathe out as you pull" },
        { at: 0.55, part: "neck", kind: "do", text: "Bar to your upper chest" },
        { at: 0.75, part: "lHand", kind: "do", text: "Let it rise slowly, arms long", cue: "full_range" },
        { at: 0.4, part: "neck", kind: "mistake", text: "Don't lean way back", cue: "back_straight" },
      ],
      mistake: {
        title: "Leaning far back to pull",
        fix: "Sit tall, lean back only slightly",
        part: "neck", cue: "back_straight",
        pose: (end) => at(end, { head: [70, 84], neck: [76, 100], lElbow: [74, 120], lHand: [96, 92], rElbow: [70, 120], rHand: [92, 92] }),
      },
      gentler: [{ when: /shoulder|neck|rotator/i, move: "pulldown", note: "Shoulder care: stop the bar at your chin" }],
    },
  };
})();
