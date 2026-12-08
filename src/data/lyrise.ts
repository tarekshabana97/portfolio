// Copy and data for the LyRise case study. Outline and body text: Tarek's
// "UX portfolio" LyRise slides (Figma PBDyfiSGGn3SWkLbM236bP, page 349:12031),
// set down in v2/lyrise-case/copy-from-slides.md (2026-11-18). His sentences are
// kept as written there; do not polish them.
// Rules: the chat-only alpha is the baseline and the profile design the outcome.
// Before = the usability tests on the alpha; after = numbers tracked in LyRiseAI
// Beta (54 users for time to a match, 16 survey answers for confidence), so the
// result is never described as a usability test or as "the same tasks". "Limited
// beta, about 300 users", never "shipped". Percentages only: no raw minutes, no
// raw ratings, no hallucination rate. The 37% is never a tile or large type. The
// alpha screenshot is the blurred copy (it showed a real candidate's name).
// American spelling.
// `screen` values are file keys: src/assets/screens/lyrise-<key>.png

export const lyrise = {
  eyebrow: 'LyRise · AI Talent Matcher · 2023',
  summary:
    "LyRise's first AI matcher answered in plain text, and employers could not tell which candidate to pick. I redesigned it around talent profiles. In the limited beta, time to a match was 54% lower than on the chat-only alpha.",
  details: [
    ['Role', 'Product designer, full-time, reporting to the CEO'],
    ['Company', 'LyRise, AI startup'],
    ['Year', '2023'],
    ['Tools', 'Figma'],
  ],
  // slide 2, side by side under the header; "My role" keeps the portrait
  brief: {
    objective: {
      eyebrow: 'Objective',
      body: 'Improve the conversion from talent request initiation to successful talent interview booking.',
    },
    role: {
      eyebrow: 'My role',
      body: 'Discovering user experience issues and creating solutions for them. To achieve this I conducted usability tests, conducted user interviews and surveys, and analyzed the qualitative and quantitative data.',
    },
  },
  stats: [
    { value: '54%', label: 'decrease in time to match' },
    { value: '19%', label: 'higher confidence in selection' },
    { value: '~300', label: 'users in the limited beta in its first month' },
  ],
  rail: [
    { id: 'overview', label: 'Overview' },
    { id: 'context', label: 'Context' },
    { id: 'discovery', label: 'Problem discovery' },
    { id: 'problems', label: 'The problems' },
    { id: 'solutions', label: 'The solutions' },
    { id: 'results', label: 'The results' },
  ],

  context: {
    label: 'Context',
    title: 'Rebuilding the platform around LLMs',
    body: [
      'LyRise is a platform for matching employers in the US and EU with AI talent in Africa and South-east Asia. ChatGPT and other LLMs had just launched, so we were rebuilding our platform with the integration of LLMs.',
      "In an agile startup, we adopted a mentality of always putting users first, and putting our product in front of users as soon as possible. So I created an MVP feature list that I extrapolated from our core function's user flow, and our dev team developed an alpha version with minimal UI, a prototype almost.",
    ],
    // the one place the alpha is shown on its own (the blurred capture)
    alpha: {
      label: 'The alpha · a chat with minimal UI',
      screen: 'alpha',
      alt: "The chat-only alpha: the assistant's reply is a paragraph per candidate, with a summary and the file paths it was read from. Names are blurred.",
    },
    // slide 6
    features: {
      title: 'MVP feature list',
      groups: [
        {
          label: 'Must have',
          items: ['LyRiseAI LLM chat interface', 'Talent database', 'Talent shortlisting', 'Interview booking'],
        },
        {
          label: 'Delighters',
          items: [
            'Chat to job request auto fill',
            'Full talent profiles (viewed by asking the LLM for more info about a talent)',
          ],
        },
      ],
    },
    // Kept, not rendered (LyriseCase.astro, SHOW_COMPARE): one browser, the alpha
    // left of the divider and the redesign right of it, and the two cards that
    // captioned it. The two replies answer different requests.
    compare: {
      label: 'Before and after · a reply with candidates',
      before: {
        chip: 'Before',
        caption: 'The chat-only alpha',
        screen: 'alpha',
        alt: "The chat-only alpha: the assistant's reply is a paragraph per candidate, with a summary and the file paths it was read from. Names are blurred.",
      },
      after: {
        chip: 'After',
        caption: 'The redesign, with talent profiles',
        // results-v2 with the empty band above the message box and the footer
        // cut, so it has the alpha's proportions
        screen: 'results-compare',
        alt: 'The redesign: the request, then three anonymized candidates with a match score, years of experience, use cases and buttons to view a profile or book an interview',
      },
      hint: 'Drag to compare',
      cursor: 'you',
      range: 'Compare the chat-only alpha and the redesign',
    },
    cards: [
      {
        eyebrow: 'Before',
        title: 'Answers as paragraphs',
        body: 'A candidate came back as a name, a summary and the files it was read from. Anything more meant asking again.',
      },
      {
        eyebrow: 'After',
        title: 'Candidates side by side',
        body: 'Three anonymized candidates come back as cards with a match score, years of experience and use cases. Each one opens a full profile.',
      },
    ],
  },

  // Slide style (Tarek, 2026-11-18: "I don't like this section being in a
  // container. Can we make it more like the slides?"): three rows on the page
  // background, each headed by its count, with the visual floating beside it.
  // Slides 8 to 10 (349:20449, 349:20716, 349:20985). Every participant's face,
  // the candidate names and s3 paths in the alpha's reply and the test links are
  // blurred into the picture files (concept-portfolio/.../lyrise-case/originals).
  discovery: {
    label: 'Problem discovery',
    title: 'Testing the alpha with users',
    body: ['After the alpha version was developed, I started testing the product with users. I conducted:'],
    rows: [
      {
        key: 'usability',
        title: '28 usability tests',
        body: 'I conducted 28 remote usability tests. The objective of the usability test was to have a user initiate a chat with the LLM to find an AI talent for a pre-defined role. I wanted to see:',
        list: [
          'how users interacted with the LLM',
          'how long it took them to find an AI talent they would want to interview',
          'what steps they would like to see next',
        ],
      },
      {
        key: 'surveys',
        title: '28 surveys',
        body: 'For those same users from the usability tests, I would fill out a post-usability test survey to document some qualitative and quantitative data. Some of those were:',
        list: [
          'whether the user found an AI talent they want to interview or not',
          'if they did, how confident were they in their selection?',
          "if they didn't, why didn't they?",
        ],
      },
      {
        key: 'interviews',
        title: '16 user interviews',
        body: 'A few months earlier, I had conducted 16 user interviews with our main target persona to understand their process for hiring and what criteria they assess when looking for an AI talent for an AI role.',
        list: [],
      },
    ],
    closing: 'The feedback from these activities also served in finding the solutions.',
    usabilityAlt:
      "A remote usability test on a video call: the call's title, the tester's shared screen with the chat-only alpha, the in-call chat with the task they were given, the tester's camera tile, blurred, and the interviewer's. The candidate names in the alpha's reply and the test links are blurred.",
    interviewAlt: "A user interview on a video call: the call's title, the participant's camera tile, blurred, and the interviewer's.",
    // slide frames 349:20180 and 349:20716, as text; the branch lines are left out
    survey: {
      title: 'LyRiseAI Alpha post-usability test survey',
      note: 'This survey is filled by the UX researcher for each usability test, the form itself is updated as per usability test notes.',
      questions: [
        { q: 'Was the user able to successfully find an AI talent they were interested in interviewing?', options: ['Yes', 'No', 'Other...'] },
        { q: 'If yes, how long did it take?', short: 'Short answer text' },
        {
          q: 'If yes, how confident is the user in their selection?',
          scale: ['1 Very unconfident', '2 Somewhat unconfident', '3 Neutral', '4 Somewhat confident', '5 Very confident'],
          options: ['Other...'],
        },
        {
          q: 'If no, why?',
          options: ['Too little information to determine', 'All recommended talents were not qualified', 'Could not prompt the LLM properly', 'Other...'],
        },
        { q: 'Did the LLM hallucinate at any point?', options: ['Yes', 'No', 'Other...'] },
        { q: 'If yes, after how many prompts did the LLM begin hallucinating?', short: 'Short answer text' },
      ] as { q: string; options?: string[]; scale?: string[]; short?: string }[],
    },
    // slide 10, the first three pairs; the answers are one CTO's
    interviews: {
      questionsLabel: 'User interview questions bank',
      answersLabel: 'User interview answers',
      by: 'A CTO, in one of the interviews',
      pairs: [
        {
          q: 'Could you briefly go over your hiring process?',
          a: 'We typically start with a detailed job description outlining the specific AI skills and experience needed for the role. We then post the job on various platforms and review incoming resumes. Shortlisted candidates go through a technical screening, followed by multiple rounds of interviews with the head of HR, me (CTO) and sometimes the CEO as well.',
        },
        {
          q: 'What is the most painful stage in that process?',
          a: "Sourcing qualified AI talent for sure. There's a huge gap between the number of AI roles and qualified candidates, so it's incredibly time-consuming to find candidates with the right mix of skills and experience.",
        },
        {
          q: 'What criteria do you have when reviewing applicant profiles?',
          a: 'I usually look for relevant experience in AI, specific skills for the required role. I also review their GitHub repositories, this is the most important factor for me. Cultural fit, problem solving abilities and potential for growth are also important factors.',
        },
      ],
    },
  },

  problems: {
    label: 'The problems',
    title: 'Three key problems',
    body: ['Usability tests and user interviews showed us we had three key problems:'],
    cards: [
      {
        title: 'Time consuming',
        body: 'Users were taking too long to figure out how to properly prompt the LLM to recommend AI talent. By my estimates, it would take the user roughly 3 to 4 minutes just trying to figure out how to prompt the LLM.',
      },
      {
        title: 'Low confidence',
        body: "Users didn't feel too confident in the recommended AI talent because they didn't have enough information until they asked the LLM for more info.",
      },
      {
        title: 'Low recall',
        body: 'When users asked a chain of follow-up questions to an original prompt, the model would begin hallucinating by the third or fourth follow-up at best.',
      },
    ],
  },

  solutions: {
    label: 'The solutions',
    title: 'Three key features',
    body: ['To address these issues we implemented three key features:'],
    panelLabel: 'The redesigned flow · two of its screens',
    screens: [
      {
        screen: 'results-v2',
        label: 'Results · three candidates to compare',
        alt: 'Results: the request, then three anonymized candidates with a match score, skills and buttons to view a profile or book an interview',
      },
      {
        screen: 'profile',
        label: 'Candidate profile · built from the CV and GitHub',
        short: 'Candidate profile · from the CV and GitHub',
        alt: "A candidate's profile open beside the results: match score, AI summary, industries and their experience",
      },
    ],
    cards: [
      {
        title: 'Conversation design',
        body: 'The goal of conversation design is to decrease the unpredictability of user prompts by having the LLM guide the user by asking specific questions, and once the LLM has sufficient info, it will make a recommendation.',
      },
      {
        title: 'Full talent profile',
        body: "The most common reason for low confidence in users' selection was lack of access to the talent's full CV and experience. So I, together with the dev team, worked on creating a full talent profile that includes all the criteria I gathered from user interviews with our target persona a few months earlier. Talents had to stay anonymous, especially their contact information, so the profile pulls from each talent's CV and GitHub while keeping them anonymized.",
      },
      {
        title: 'Improved recall',
        body: "In order to create the conversation design, the LLM's recall needed to be improved to keep track of everything said in the conversation before making the AI talent recommendations. This also allowed the LLM to perform better with follow-up prompts from the user without hallucinating, so this one feature answered two of the problems.",
      },
    ],
    // the four-screen strip that was "Across the flow", with its one-line lead
    flow: {
      body: 'People compare three candidates in one place, open a full profile, and book an interview without leaving the chat.',
      panelLabel: 'Find AI talent · request to booked interview',
      panelShort: 'Find AI talent · request to booking',
      screens: [
        { screen: 'ask', label: 'Ask', alt: 'The start screen: "what AI talent are you looking for?" with a message box and suggested roles' },
        {
          screen: 'profile-scrolled',
          label: 'Profile · use cases, education, skills',
          alt: "The candidate profile scrolled to the candidate's AI use cases, education and skills",
        },
        { screen: 'pick-time', label: 'Pick a time', alt: 'Booking an interview with a candidate: a calendar, a call length and time slots' },
        {
          screen: 'booked',
          label: 'Interview booked',
          alt: 'The chat after booking: the candidate is marked Booked and the interview time sits in the conversation',
        },
      ],
      // shown on the pill of a side-scrolling strip at phone width
      swipe: 'Swipe for more',
    },
  },

  results: {
    label: 'The results',
    title: 'What LyRiseAI Beta showed',
    body: [
      'After the dev team worked on these improvements, we launched LyRiseAI Beta and tracked some key metrics. These numbers were from about 300 users in the first month.',
      'The average time it took 54 users to find an AI talent match after initiating a chat went down by 54%. 16 of the 54 users that booked an AI talent for an interview responded to our survey, and their confidence in their selection was 19% higher.',
    ],
    panelLabel: 'Alpha usability tests and the beta',
    panelShort: 'Alpha tests and the beta',
    legend: { before: 'Chat-only alpha', after: 'LyRiseAI Beta' },
    note: 'Bars are relative to the alpha',
    // bar lengths are a share of the longest bar in the row; no raw minutes
    rows: [
      { title: 'Time to a match', hint: 'shorter is better', value: '54% faster', before: 1, after: 0.46 },
      { title: 'Confidence in the pick', hint: 'higher is better', value: '19% higher', before: 1 / 1.19, after: 1 },
    ],
    // the pair "Looking back" used; the 37% stays in the body text (Tarek,
    // 2026-11-11: never a headline or a stat)
    cards: [
      {
        title: 'Talent request to match',
        body: "For the total conversion of initiated chats to talent matches, there was a 37% decrease. My hypothesis for this is that we're comparing data from usability tests (where users are in an interview and given a clear task to try to accomplish) with data from a public beta release where there are many more factors at play (for example, for some users, if the LLM took too long to load, they could have just left). So further testing and analysis will be required to improve this conversion rate.",
      },
      {
        title: 'What I would do differently',
        body: "In retrospect, I think one of the biggest mistakes made was in the initial user research. It was not prioritized due to the rush to get the product in front of users, which is normally fine as that gets you direct feedback in the shortest time. However, in this case, LLMs were a new, somewhat revolutionary, technology. It would have been wiser to spend more time in the user research phase to better understand how to best implement LLMs for the user's needs.",
      },
    ],
  },

  next: { frameLabel: 'Next case study' },
};
