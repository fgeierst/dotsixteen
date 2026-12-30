# r0042 feat(account): naming a dot publishes it

- **Status:** Open. Three decisions were recorded on 2026-12-28 (see below); nothing was built.
- **Date:** 2026-12-28

## The idea

Publishing would be deliberate for each dot. New dots start unnamed and stay in `localStorage` until someone names them. A named dot goes into the account and is public with its history. The replay checkbox at login and the switch after Copy link go away. Login would explain which named dots are about to become public, rather than warning that all dots in the browser will become public.

This was a walkthrough of the app and code at 0.43.0, with mockups drawn into the page. No one was observed using the design.

## Where a name comes from

| Where | Behavior in 0.43.0 | What would happen if any title counted as a name |
|:--|:--|:--|
| Title field | Saves on every key | A pause could publish a half-typed title |
| New dot | Generates a title such as “Brave otter” | The new dot would already be named |
| Fork | Counts up the title | A fork of a named dot could become public at once |
| First edit of someone else's dot | Keeps their title | The edit could be published under your account without a choice |
| Open an HTML file | Takes its `<title>` or file name | Dropping a file could publish it |
| Older local dots | May already have generated titles | Login could publish them, now with history |

**Recorded decision:** only people give dots titles. A new dot has none, editing someone else's dot clears its title, and duplicating a dot keeps the title. A separate flag marks a title as explicitly chosen when someone types it and presses Enter or leaves the field. Whether a duplicate also keeps that flag was open. Imported files would no longer supply a title, and conflict copies would need a marker other than appending “(older)” to the title.

One alternative was to keep a title from a fork, file or link as an unconfirmed suggestion. The dot would stay in the browser until the person confirmed the title. This would preserve the title when editing someone else's dot or opening a file. The alternative was discussed but not adopted.

## What publishing exposes

[The replay-sharing decision](../decisions/d0036-share-replay.md) made replay opt-in because steps include deleted text. For example, if someone pastes a password into a private dot, deletes it, and names the dot a day later, publishing the whole history exposes the password even though it no longer appears in the editor.

| Where public history begins | Benefit | Cost |
|:--|:--|:--|
| At the first step | A complete replay and a simple rule | Exposes text entered while the dot was private, including deletions |
| At naming | Private edits stay private without another control | The replay starts with code already in place, as a fork does |
| At the first step, after asking | A complete replay with explicit consent | Adds a dialog and another choice |

**Recorded decision:** for a newly published dot, share the history from its first step. The risk of exposing deleted text was accepted. Whether this should also expose history previously kept private for existing public dots was left open.

## Title field and publishing

**Recorded decision:** label unpublished dots “Unpublished” and italicize the title without an underline; public dots have no status mark. Keep the word alongside the visual treatment so the state is not conveyed by italics alone.

The rest of the design was a proposal:

- Show a non-modal “Publish this dot?” panel by the focused title field for someone logged in with an unpublished dot. Explain that publishing includes history. Put the panel above the field on narrow phones and below it in a wide window.
- Tab from the title field to **Publish**. Enter or the button publishes; Escape closes the panel. An attempt with no title explains what's missing. On phones, use `enterkeyhint="send"`.
- Leaving the field would keep the title but would not publish. This would separate naming from publishing: on a phone, an ordinary tap elsewhere can leave the field, so publication would require an explicit action.
- Associate the explanation with the field via `aria-describedby` and announce “Published” via `ariaNotify`. Calculated contrast was 8.8:1 for muted text and 14.5:1 for the Publish button.
- Use “Name it” as the placeholder. Put “Unpublished” below an unpublished title and beside the code summary in the dots list. In the title field, an error or long-link note takes precedence. Omit the status line when there is no title or no login.

Other options were set aside: “Name to publish” as the placeholder was clipped on phones and disappeared on typing; “Enter to publish” below the title had no room to explain the history and nothing to tap; a button inside the title field left about 80 px for the title on a phone; and a dialog after Enter interrupted naming. A dashed underline was unwanted, and there was no green text token for a status dot.

## The journeys

| Journey | Proposed behavior |
|:--|:--|
| First visit, logged out | A title is just a label. The field does not promise to publish. |
| Log in | Say how many named dots go into the account and list their titles. Other dots stay in this browser. |
| Publish while logged in | Explain what goes public before the action, near the title field. |
| Rename | Update the record. |
| Clear the title | Unresolved; the proposal was to keep the old title and use Delete to remove the dot from the account. |
| Copy link to an unpublished dot | Use a long link without a replay; offer “Publish, for a short link”. |
| Copy link to a published dot | Use a short link and say others can replay how it was made. |
| Open another device | Unpublished dots are absent there. |
| Log out | Published dots leave the browser; say that unpublished dots remain, especially on a shared computer. |

In the list, unnamed dots all say “Untitled”; their picture, time and lines of code tell them apart. The list would drop its blanket “Public, in your account” message and mark unpublished rows individually.

## Existing dots

The migration proposal was to keep existing public records public and count them as named. For records whose history was not already shared, start public history at the switchover rather than expose old deletions on the next edit. Treat local dots with generated titles as unnamed. There is no reliable way to tell which old titles were deliberately chosen; matching the two word lists in `name.ts` was suggested as a heuristic.

## Open questions

1. Is a duplicate named, and therefore public immediately if the original is? The proposal was to show its title but require confirmation.
2. Can a named dot created while logged out share a replay by link? The proposal was to require publication in an account, which would remove replay sharing for people without one.
3. Can a named dot be made private again without deleting it?
4. Is it acceptable for unpublished dots not to sync? [The account decision](../decisions/d0032-account.md) previously ruled out private dots for that reason.
5. Should history previously kept private for existing public dots also become public? The migration proposal was to leave it private.

## Not checked

- Whether people expect naming to publish a dot. In most editors, naming is saving.
- Real devices, especially iPhones with the keyboard open, and screen readers.
- Implementation effort.
