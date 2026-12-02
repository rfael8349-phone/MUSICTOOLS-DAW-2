# MUSICtools — Public Beta Launch Plan

## Launch decision
Audience: everyone.
Access: free and open.
Funding: bootstrapped.
Positioning: independent, experimental, browser-based music studio prototype.

## Repository integration
- Keep the existing DAW entry point at the repository root (`index.html`).
- Publish the marketing page separately at `launch/index.html`.
- The landing page links into the existing app using `../index.html`.
- Do not replace the root DAW or change its routing during this launch task.
- Before public promotion, verify the GitHub Pages deployment path and test the landing-to-app link on a phone and desktop.

## Pre-launch gate
1. Test the actual current deployed build on iOS Safari and Android Chrome.
2. Test one desktop browser.
3. Confirm microphone permission prompts and recording start/stop.
4. Test add track, playback, sample import and save/restore behavior.
5. Check layout in portrait and landscape, including iPhone safe areas.
6. Confirm no console-breaking errors and that the service worker serves the expected build.
7. Make a short screen recording of only workflows that passed testing.
8. Add a privacy notice explaining what is stored locally, what is transmitted and whether any analytics are used. Do not collect emails or recordings until this is documented.

## Launch sequence
### Soft launch — first 20 testers
- Invite musicians across different devices and experience levels.
- Ask them to test one specific workflow, not the whole product.
- Collect device, OS, browser, steps, expected result and actual result.
- Fix blockers before broad promotion.

### Public beta — first 100–500 visitors
- Publish the landing page.
- Share one concise English post and one Spanish post.
- Publish a short real screen recording.
- Share in relevant communities only where self-promotion is permitted; follow each community's rules.
- Reply to feedback and publish known limitations.

### Discovery — next 30 days
- Post 2–3 short demonstrations per week.
- Publish one development update per week.
- Prioritize bugs by severity and frequency.
- Track visitors, prototype opens, returning testers and successful test workflows.
- Do not spend on ads until retention and product value are demonstrated.

## Feedback template
- Device and model:
- Operating system:
- Browser and version:
- What I tried:
- What I expected:
- What happened:
- Steps to reproduce:
- Screenshot or short clip (optional; remove personal information):

## Initial success metrics
- 20 testers complete at least one test workflow.
- 10 useful, reproducible feedback reports.
- No unresolved critical data-loss or recording-blocker bug before broad promotion.
- Measure return usage after 7 days; do not treat page views as product-market fit.

## Release communications
- Be explicit that the prototype is experimental.
- Do not claim professional-grade audio, zero latency or universal USB/MIDI compatibility.
- Do not promise features that are not present in the deployed build.
- Do not publish a release date for native apps until engineering and store requirements are confirmed.

## Future commercialization
Keep the public prototype free during validation. Do not introduce paid plans until users demonstrate repeated use and there is a clear, supportable paid value proposition.
