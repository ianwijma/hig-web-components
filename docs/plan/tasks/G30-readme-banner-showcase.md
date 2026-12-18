# G30: README banner: showcase app

## Goal

Design a new README banner together with the owner: a very simple app screen built from our own components, as a showcase of what the library can do. It replaces the first banner, which is only crops of story screenshots.

## Scope

- Design the banner with the owner, step by step. The owner picks from pictures; the agent does not decide the design alone.
- Things to settle together:
  - what kind of app it shows (for example settings, music, notes, mail)
  - platform: iOS, macOS or both side by side
  - light, dark or both (GitHub can show a different picture per theme)
  - which components and how much Liquid Glass it shows
  - the backdrop behind the glass
- Build the chosen screen with the real components, as a Storybook story (`Showcase/Banner`).
- Take the banner picture from that story with a script, so it can be made again after a component changes.
- Replace `docs/img/readme-banner.png` and update the alt text in `README.md`.

## Out of scope

- A working app: no real data, navigation or logic. One static screen is enough.
- New components or changes to components. Report a gap, do not fix it here.
- A separate website or landing page.
- Publishing the banner anywhere other than the README.

## Depends on

- All component tasks (S01 to S57). This is the last task on purpose, so the banner can use everything.

In the tracker this is written as the tasks nothing else depends on: S02, S12, S14, S16, S17, S19, S20, S21, S22, S26, S29, S30, S31, S35, S38, S39, S40, S44, S45, S47, S48, S49, S50, S52, S54, S56, S57.

## Decisions that apply

- Q29: no straight copying of other people's code. The same goes for the design: the screen looks like an Apple-style app, but it is not a copy of a real Apple app, and it uses no Apple artwork, logos or SF Symbols.
- Owner rule: every visual choice is shown as a picture first, with before and after side by side.

## Unconfirmed items it builds on

Stop and ask the owner instead of deciding these.

- Everything under "Things to settle together" in Scope.

## Done when

- [ ] The owner has chosen the app idea, platform, theme and layout from pictures.
- [ ] The screen is a Storybook story built only from our components.
- [ ] A script makes the banner picture from that story.
- [ ] `README.md` shows the new banner, with alt text that describes it.
- [ ] The owner has approved the final banner, seen next to the old one.

## Suggested names

- Branch: `docs/g30-readme-banner-showcase`
- PR title: `G30: README banner showcase app`
- Thread title: `G30 README banner showcase`

## Sources

- [README](../../../README.md)
- [Current banner](../../img/readme-banner.png)
- [Registry tier 5, app shells](../component-registry.md#tier-5-navigation-and-app-structure-24)
- [Decisions](../../decisions.md)
