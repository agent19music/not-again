# Gooned notification voice

Implemented direction: conversational, ironic, affectionate, and specific to someone
who builds software. Include the requested "good boy" streak praise. Use contractions
and whole thoughts. Keep controls, errors, and permissions straightforward.

## Content inventory

- 60 shipping and craft check-ins, including "I hope you're shipping something cool."
- 60 dev jokes, covering side projects, design details, scope, compilers, and shipping.
- 48 cheeky streak messages, including "You're such a good boy for going {hourCount} goon free."
- Rewritten daily check-ins, follow-ups, milestones, patterns, breaks, and encouragement.
- 434 addressable templates total. This includes four milestone variants registered
  under each of the 13 existing milestone offsets; those are not 52 distinct messages.
- 72 default quotes. User-authored quotes continue to replace only the quote category.

Content lives in `src/lib/notifications/content/banks.ts` and `content/quotes.ts`.
Append rows within each category to keep template IDs stable. Edit existing wording
in place. Keep titles within 40 characters and bodies within 140 after interpolation.
No logged sites or subjects are interpolated into the rewritten notifications.

## Scheduling

Shipping encouragement, dev jokes, and cheeky streak praise each have their own
Settings toggle. All three default on for this app's requested voice. Existing saved
preferences and custom quotes are preserved; missing new category keys receive defaults.

Dev categories join the weighted daily selection and get a random whole-hour slot
inside the active window. They are not a notification every hour. Planned messages
retain 90-minute spacing. The existing 3–5 daily reminder setting is unchanged;
follow-ups share that budget, and milestone notifications remain separate.

Streak praise requires a logged entry and at least an hour elapsed. Its numbers use
the scheduled delivery timestamp. A new entry rebuilds pending daily messages so
old streak numbers are replaced. Android can delay delivery; the copy represents
the scheduled time, not a live count at eventual OS delivery.

Daily templates avoid recently used/scheduled IDs across today's and tomorrow's plans.
Follow-ups rotate rather than always selecting the first line. Up to two enabled
follow-up categories are selected per new latest entry. Old pending follow-up copy
is refreshed, and disabled categories are removed during reconciliation.

When JavaScript did not observe a notification arriving, elapsed registered schedules
are treated as used for the daily cap and rotation. This is a conservative estimate,
not a delivery receipt. All-disabled categories stay silent. New entries and preference
changes share one scheduling pipeline to avoid overlapping cancellation/reschedule work.

Android channel IDs now live on the trigger, matching the installed Expo API. A normal
replan no longer cancels a pending manual test notification. Partial scheduling failures
are saved and surfaced for retry rather than silently reported as success.

## Settings

Labels describe actions: Send reminders, Daily reminder limit, Follow up after I log,
and My reminders. Quiet-hour formatting is independent of the label text. Permission
status refreshes on entry and when returning from phone settings. Async actions have
an error and retry path. Saving a custom reminder keeps the draft if scheduling fails
and does not duplicate it on retry. Preference writes are serialized and published
after storage succeeds.

## Review status and remaining work

Tests in `tests/notifications.test.mjs` cover inventory integrity, rotation, interpolation,
hourly slots, custom quotes, and the reminder budget. They have not been executed,
in accordance with the project's testing boundary. No autonomous UI QA was performed.

The Settings crash reported on the installed November 9 Android release is still
unconfirmed. Saved logs did not contain its exception and the phone disconnected
before a fresh reproduction was captured. The current checkout already has a newer
navigation structure; these changes must not be represented as a verified crash fix.

Native delivery requires a fresh installed build; the release already on the phone
will not pick up this source change. The browser preview can show Settings but cannot
send native notifications.

Manual review: open Settings from Log and Stats; toggle each new category; edit quiet
hours; save/delete a custom reminder; send a test notification on Android; log a new
entry and inspect subsequent streak praise. Review the bank's actual tone on the phone.
