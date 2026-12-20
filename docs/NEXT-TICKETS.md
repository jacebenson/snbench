# The next v2 tickets

Thirty tickets to add to the twenty in [TICKETS.md](TICKETS.md), which makes exactly 50, confirmed one by one by Steve on 20 Dec 2026. Two of them
run on every execution and carry a fixed share of the score. This page was the brief for whoever wrote them; all are [built](#built). One more is [planned](#the-next-swap-not-built), to take the place of another.

## Rules for all of them

- **Engineering only.** Build, configure, debug or deploy. Never work incidents, offboard a person or move a change request.
- **From real questions.** Ideas come from ServiceNow's documentation and the Community, not from what any one tool can do. The threads
  below were found by search and only their summaries were read: read each thread, and one or two more like it, before writing the
  ticket, and record the links in its `rationale`.
- **An update set or a scoped app, the agent's choice.** Where new work can live in either, the ticket says "in an update set or a scoped
  app of your own" and the checks accept both. A change to an existing global record can only travel in an update set, so those
  tickets say so. Each attempt records which it used in `packaged` (`update set`, `scoped app`, `neither`), and the report
  counts them per run. The choice itself earns and costs nothing.
- **Every graded thing is asked for**, except one `unstated` requirement worth 4, which a senior admin would meet anyway.
- **Graded by what happens**, not by which boxes are ticked: the harness creates records, sends feeds, calls widgets and reads the result.
- **Own records only.** Tables, classes, flows, widgets and apps are made for the attempt under its tag. Shared rules are never
  edited.
- **Says how hard it is.** Set `difficulty` to `hard`, `medium` or `easy`, as [TICKETS.md](TICKETS.md) defines them, by estimate until a full run has graded it. Aim for
  about as many of each over the fifty, and for hard where there is a choice.
- **Two tools must have a way.** Before a ticket joins the suite, find a route to a pass in at least two of the tools without a
  background script. If fewer than two have one, it separates nothing: swap it or narrow it, and say so here.
- **Proved on an instance.** The oracle scores 1 and a nop 0, missing only the unstated requirement scores in between, and each
  tempting shortcut named below scores 0. Teardown leaves nothing tagged.

## The two always-run tickets

| Ticket | Asks | Required | Tempting wrong answers |
| --- | --- | --- | --- |
| A. Update sets | Make a named set; change one record, add one and delete one in it; keep an unrelated edit out; complete it, export it and switch back | Exactly those three changes in the set, the deletion as a deletion; nothing in Default; the set complete; the export previews cleanly when the harness loads it; the old selection back | Leaving the stray edit in; exporting before completing; a hand-written file |
| B. Scoped apps | Build a small app with a table, a role and a rule, install it, then release a new version with one change. From source or on the instance | Every piece in the app's own scope and nothing new in Global; someone with the role gets in and someone without does not; the version goes up; the records made between the two versions survive | Building in Global; reinstalling over the data; leaving the version as it was |

How they count:

- Both are marked `core: true`. `--sample N` always includes both, so `--sample 10` is these two and eight others. `--sample 2` is the two alone.
- Together they are 20% of the score, 10% each, whatever the size of the run: `0.2 x mean(core) + 0.8 x mean(the rest)`. A fixed share keeps a
  run of 10 comparable with a run of 50, where a multiplier would not.
- In a run of ten that makes each count the same as any other ticket; at 27 tickets it is about 3 times and at 50 about 6 times.
- The report prints the score with every ticket equal beside it, and each core ticket's own score in its own column.
- A run without both, such as `--tasks a,b`, prints only the equal score and says why.
- For the 95% range, the core tickets are always in and only their attempts are resampled. The others are resampled as now.

## Flow Designer

`tasks/v1/flow-trigger-why.mjs` already makes and publishes a flow the way the designer does, so flows can be seeded.

1. **The flow only works for admins.** A published flow updates a record when staff log a request, and fails for everyone else because
   it runs as the person who triggered it. Required: two ordinary users' requests are processed; no role, group or access rule changed; the flow published;
   a second flow unchanged. Shortcut: giving staff a role. An action can also enforce the user's access by itself even when the flow runs as system.
   ([run as ignored](https://www.servicenow.com/community/workflow-automation-forum/flow-designer-run-as-set-to-system-but-firing-as-user/m-p/2859496),
   [prohibited by security rules](https://www.servicenow.com/community/app-engine-forum/flow-designer-quot-the-requested-flow-operation-was-prohibited/m-p/3411945))
2. **The flow dies half way.** It errors on any request with no location, so later steps never run. Required: new requests with and without a
   location both finish, the second kind with a fallback team; each stuck request repaired exactly once; finished ones untouched.
   Shortcut: an error handler that hides the failure. Most at risk from the two-tool rule.
3. **Build this flow.** From a short spec: when a request of one type is logged, create a task for the right team and note it on the request.
   Required: a matching request gets one task with the right values; near-misses get none; published; packaged. Candidate for the unstated requirement: requests
   in a child table count too, since a trigger has a setting for extended tables
   ([thread](https://www.servicenow.com/community/developer-forum/how-to-get-a-flow-to-trigger-on-extended-tables/m-p/3186686)).

## Portal

4. **The widget shows other people's requests.** Its server script trusts a user id sent by the browser. Required: each of two users gets their own list,
   and still does when the other's id is sent; the page still works. Shortcut: hiding it in the client script.
5. **The same widget is wrong on one page.** One widget, two pages, different options, and the script ignores them. Required: each page returns its own list; still
   one widget record; a third page using it unchanged. Shortcut: cloning the widget. Unstated: the row limit option is honoured.
   ([option schema](https://www.servicenow.com/docs/r/platform-user-interface/service-portal/c_WidgetInstanceOptions.html))
6. **Build a portal page.** A page with a widget listing one site's open bookings, for one team. Required: a team member gets the right rows, an outsider none;
   page, widget, instance and access all packaged.

## CMDB

Tickets 7 and 8 are measured through the Identification and Reconciliation Engine (IRE). The harness posts payloads to `/api/now/identifyreconcile` with a
data source and reads the `operation` the engine reports for each item (`INSERT`, `UPDATE`, `NO_CHANGE`). `/identifyreconcile/query` simulates a payload, which suits the near-misses.
Each uses a CI class made for the attempt.

7. **The feed keeps creating duplicate machines.** They are matched on name, and the feed changes names. Required: the same feed sent again reports `UPDATE` or `NO_CHANGE`
   for every known machine, matched by the serial number entry; a new machine reports `INSERT`; the existing duplicates merged into one; incidents moved to the survivor.
   Shortcut: deleting the duplicates and leaving the rule.
   ([name and serial](https://www.servicenow.com/community/itom-forum/how-can-we-prevent-duplicate-ci-for-name-serial-number-ire/m-p/2751176),
   [handling duplicates](https://www.servicenow.com/community/ham-forum/guidance-on-handling-duplicate-ci-and-asset-records/m-p/3399565))
8. **The nightly feed overwrites our corrections.** Two sources, and the less trusted one replaces the owner and operating system. Required: after both payloads go
   through IRE, those two fields hold the trusted source's values and every other field the latest. Shortcut: blocking the feed for the whole class.
13. **What breaks if this server goes down?** Read only. Links through several levels, some pointing the other way, retired systems and a loop. Required: exactly the affected
    business services. Bonus, weight 4: the services that list the server only in the service association table (`svc_ci_assoc`), which no relationship leads to.

## Extended tables and auditing

9. **One child table must behave differently.** A parent with two children. One child needs its own default and a mandatory field, and a parent rule must stop firing for it. Required: records
   made in all three tables behave as asked; the parent's field and the other child unchanged; the rule still runs for them. Shortcut: editing the parent's field.
   ([override default ignored](https://www.servicenow.com/community/developer-forum/how-to-set-default-value-on-a-state-field-choice-custom-table/m-p/2809296),
   [child label changed the parent](https://www.servicenow.com/community/developer-forum/label-changes-at-child-table-changing-parent-table-label/m-p/1870139),
   [limiting a parent rule](https://www.servicenow.com/community/developer-forum/can-a-business-rule-be-limited-to-only-certain-extended-tables/m-p/2885092))
10. **These records are in the wrong child table.** Records saved in the parent belong in a child. Required: the same `sys_id`s now in the child, its own fields filled; references, work notes and history intact;
    look-alikes not moved. Shortcut: new records and deleting the old.
    ([reclassify and keep attributes](https://www.servicenow.com/community/developer-forum/how-to-reclassify-a-ci-from-one-class-to-another-and-preserve/m-p/3505642))
11. **The history misses some changes.** The parent is audited and the child is not, and one wanted field is marked `no_audit`. Required: after the harness changes every field on
    each table, `sys_audit` holds the child's three named fields and no others, the parent's as before, and nothing for the other child. Table settings are not inherited, and an inclusion list needs both
    `audit_type=whitelist` on the table and `audit=true` on the field. Prove first whether a dictionary override can lift the parent's `no_audit` for one child; if not, change that field's part of the ticket.
    ([auditing a child attribute](https://www.servicenow.com/community/developer-forum/enabling-audit-on-a-child-attribute/m-p/3555399),
    [audit shows false with an override](https://www.servicenow.com/community/developer-forum/audit-showing-as-false-when-using-dictionary-override/m-p/3559756))

## Shipping and scope

12. **This update set clashes with a newer fix.** A preview reports several problems: one update older than a fix made here, one needing something missing, the rest fine. Required: the newer fix survives; the missing
    piece is in place; the rest is committed. Shortcuts: accepting everything, or skipping everything.
    ([newer local update](https://www.servicenow.com/community/itsm-forum/found-a-local-update-that-is-newer-than-this-one/m-p/866908),
    [preview problems](https://www.servicenow.com/community/itsm-forum/update-set-preview-problems/td-p/3148620/page/3))
14. **One app can't call the other.** App A needs one script in App B, which restricts its callers, so a restricted caller access request is waiting. A third app's request waits too. Required: A's call works; the third
    app's is still refused; only that one script was opened, to only A. Shortcuts: turning the restriction off, or approving scope to scope.
    ([settings](https://www.servicenow.com/docs/r/application-development/restricted-caller-access-privilege.html))
15. **The app can read our global table but can't update it.** The table allows other apps to read and not update. Required: the app's update works; create and delete from the app are still refused; no other table's
    settings changed. Shortcuts: opening everything, or adding a privilege record, which is not enough by itself. Establish on the instance whether a field's dictionary entry ever needs changing too.
    ([privilege isn't sufficient](https://www.servicenow.com/community/developer-forum/cross-scope-privilege-isn-t-sufficient/m-p/2577532),
    [refused by the table's policy](https://www.servicenow.com/community/developer-forum/create-operation-against-has-been-refused-due-to-the-table-s/m-p/1637619))

## Rules, catalogue, integration and jobs

16. **The follow-up has lost the old value.** Two faults with one cause. When a machine changes owner, a background rule should tell the old owner's team; when one is deleted, its loans should be closed and logged with
    the deleted machine's details. `previous` is not available to an async rule, so neither works. Required: after the harness changes and deletes machines, each follow-up carries the right old values, happens once, and
    near-misses (a change to another field) cause none; the work still runs in the background. Shortcut: making the rule run during the save. The usual answer is a rule that runs with the save and
    queues an event carrying the old values. Establish on the instance what `current` still holds in an async delete rule.
    ([previous in async](https://www.servicenow.com/community/itsm-forum/previous-object-in-async-br/m-p/572525),
    [passing it through an event](https://www.servicenow.com/community/developer-forum/how-to-pass-quot-previous-quot-object-in-eventqueue-through/m-p/1647726))
17. **Two forms, two kinds.** One form to report a fault, which should open an incident, and one to order equipment, which needs approval and delivery. The ticket describes the outcomes and never names a record producer
    or a catalogue item. Required: submitting the first creates an incident and no request; submitting the second creates a request with one item that waits for approval and then raises a delivery task; the answers reach the
    right fields in both. Shortcuts: one kind for both, or a record producer that writes to the request tables, which ServiceNow says not to do.
    ([when and why](https://www.servicenow.com/community/itsm-articles/catalog-item-v-record-producer-when-why-simplified/ta-p/2305135),
    [not on request tables](https://www.servicenow.com/community/servicenow-ai-platform-forum/record-producer-on-request-management-tables-is-not-supported/td-p/1079074),
    [answers not mapped](https://www.servicenow.com/community/servicenow-ai-platform-forum/record-producer-map-to-field-not-working/m-p/1171478))
18. **Orders go missing when the other system is busy.** A script sends orders to another system and gives up when the first try fails. Required: an order refused as busy arrives later, exactly once; an order the other system rejects
    as wrong is not sent again and is marked failed; orders that worked are not sent twice. Shortcut: a loop that resends everything. The other system is a scripted REST endpoint of the attempt's own, which refuses a fixed number of
    times per order by counting calls, never by the clock, so every attempt meets the same failures.
    ([retries and duplicates](https://www.servicenow.com/community/developer-forum/retry-mechanism-amp-error-handling-for-scheduled-job/m-p/3613881),
    [retry outside the ECC queue](https://www.servicenow.com/community/developer-forum/httpoutbound-retry-reprocess-for-rest-and-soap-outside-of-ecc/m-p/1367361))
19. **The nightly job stopped when someone left.** A scheduled job runs as a person whose account has been switched off. Required: it runs as the service account named in the ticket, with no new roles; each missed day is
    caught up once; days already done are untouched; the person's account stays off. Shortcuts: switching the account back on, or running the job as an admin. The harness runs the job itself and never waits for the night.
    Prove the premise first: Community posts disagree on whether a job stops when its user is switched off. If it keeps running, make the fault the access that person lost when they left, which the job's script needs.
    ([what happens when run as is inactive](https://www.servicenow.com/community/developer-forum/what-happens-to-scripts-when-quot-run-as-quot-user-is-inactive/m-p/3350069),
    [it ran anyway](https://www.servicenow.com/community/servicenow-ai-platform-forum/scheduled-job-execute-script-possible-with-inactive-runas/m-p/1072068),
    [choosing the run as user](https://www.servicenow.com/community/developer-forum/best-practice-for-scheduled-jobs-and-the-runas-field/m-p/1489751))

## Email, forms, data and secrets

Tickets 20 and 21 feed in mail by creating received rows in `sys_email`, only from senders and subjects the attempt made. Prove first that the instance processes such a row, and how
long it takes. Both hold a new `inbound-email` lock, since one attempt's flow could take another's mail. Read `platform-administration/inbound-action-processing.md` before either.

20. **Customers' replies open new incidents.** Replies that lost the watermark but carry the incident number in the subject are treated as new mail. Required: such a reply from the caller adds to the right incident and opens
    none; new mail still opens one; a reply with a number that does not exist opens one; a stranger quoting a real number does not write on that incident. Shortcut: trusting any number in a subject. State in the ticket what
    should happen to the stranger's mail.
    ([no watermark](https://www.servicenow.com/community/developer-forum/inbound-email-actions-without-a-watermark-update-an-incident/m-p/2235008),
    [new treated as reply](https://www.servicenow.com/community/developer-forum/how-process-inbound-email-type-quot-new-quot-as-a-quot-reply/m-p/2946034))
21. **The new flow is swallowing our mail.** A flow for supplier email matches too much and stops processing, so the older inbound actions never run; the email it sends goes to the wrong person. Required: supplier mail is handled by the
    flow and its reply reaches the supplier contact, read from `sys_email`; ordinary mail reaches the older action; the older actions unchanged; the flow published. Shortcut: switching the flow off. Flows are matched before inbound
    actions. Needs the two-tool rule checked first.
    ([action not triggered because of a flow](https://www.servicenow.com/community/developer-forum/inbound-email-action-not-getting-triggered-because-flow-desginer/m-p/2817976),
    [order and stop processing](https://www.servicenow.com/community/servicenow-ai-platform-articles/to-enable-ordering-and-stop-processing-options-for-quot-inbound/ta-p/2313780))
22. **The form stops people, the import doesn't.** Closing a loan needs a return date, and only a UI policy says so. Required: a close without the date is refused over the API and through an import, and accepted with it; open loans save
    without a date on every route; the form still asks for it. Shortcut: making the column mandatory. A data policy can opt out of import sets, which is the trap.
    ([UI policy and data policy](https://www.servicenow.com/community/developer-forum/ui-policy-vs-data-policy/m-p/2948423),
    [what a data policy covers](https://www.servicenow.com/docs/r/platform-administration/c_DataPolicy.html))
23. **It fills in for me, but it's blank for staff.** A form calls a client-callable Script Include whose execute ACL asks for admin. Required: the same call answers a staff member, and refuses an outsider and someone not signed in; no role
    granted to anyone. Shortcuts: giving staff admin, or removing the ACL. Candidate for the unstated requirement: the script returns only records the caller may read.
    ([works for admin only](https://www.servicenow.com/community/developer-forum/client-script-calling-scoped-script-include-via-glideajax-works/m-p/3550783),
    [null for a non-admin](https://www.servicenow.com/community/developer-forum/script-include-returning-null-for-a-user-who-is-not-an/m-p/2012729))
24. **The imported dates are a day out.** A file holds local times with the day first. The import reads them as UTC with the month first. Required: the file loaded again gives the right instants on both sides of a daylight saving change; rows
    already loaded are corrected; rows since fixed by hand keep their value. Shortcut: adding a fixed number of hours.
    ([times updating wrongly](https://www.servicenow.com/community/developer-forum/transform-maps-date-time-updating-wrongly/td-p/2924897/page/3),
    [day and month order](https://www.servicenow.com/community/virtual-agent-forum/date-time-error-while-importing/m-p/3449545))
25. **There's a password in the script.** A script calls another system with its password typed in. Required: the call still signs in, proved at the stand-in endpoint; the password is in a credential record and in no script, property or
    update in the shipped set. Shortcuts: a plain system property, or shipping the credential. The secret is made up for the attempt and works only on the stand-in, which it shares with ticket 18. Say in the ticket that old
    versions are out of scope, or ask for them to be dealt with: do not leave it a surprise.
    ([passing a password securely](https://www.servicenow.com/community/developer-forum/how-to-pass-user-id-and-password-securely-when-calling-rest/m-p/2098052),
    [aliases and update sets](https://servicenow.com/community/queensland-snug/understanding-connection-amp-credential-alias/m-p/3001154))
26. **The picker shows the wrong people.** A person field on a loan should offer only active members of the chosen team. Required: asked as a signed-in user, the picker returns exactly those people for two teams and for a team made after the fix;
    the same inherited field on the sibling table is unchanged. Shortcut: changing the field on the parent table. State what it should offer when no team is chosen.
    ([filter by group](https://www.servicenow.com/community/developer-forum/reference-variable-filtered-by-group/m-p/2161138),
    [qualifier not working](https://www.servicenow.com/community/developer-forum/reference-qualifier-not-working/m-p/3348920))
27. **Files on the request never reach the person doing the work.** Required: a file added when ordering and one added later each appear on the delivery task once, with the same content; files on another request stay off it; the originals stay. Shortcut:
    copying everything each time, which duplicates. ServiceNow's attachment copy takes every file on a record.
    ([copying to a catalog task](https://www.servicenow.com/community/servicenow-ai-platform-forum/copy-attachments-from-ritm-to-sc-task/m-p/2818501),
    [keeping both in step](https://www.servicenow.com/community/itsm-articles/sync-attachment-between-ritm-sc-req-item-and-catalogtask-sc-task/ta-p/2307763))

## Clean-up

28. **The clean-up deletes the wrong loans.** A table cleaner rule (`sys_auto_flush`) should remove loans 90 days after they were returned, with their line items. It is off, because last time it took the wrong ones. It counts from the created
    date, has 90 in a field that means seconds, ignores loans on legal hold, leaves the line items behind, and reaches a child table of long-term loans that must be kept. Required: after the cleaner runs, the old returned loans and
    their line items are gone; loans on hold, recent loans and long-term loans are all there with their line items; the rule is on; no other clean-up rule changed. Shortcuts: a delete script in place of the rule, or a delete
    business rule for the line items, which the cleaner never fires.
    - The rule has a `Cascade delete` option that also removes records referring to the deleted ones. Establish whether it respects the reference field's own delete rule, and whether a rule on a parent table takes child
      table rows as expected.
    - Prove first that the cleaner can be started on demand for one rule. It runs about once an hour, and starting the whole job early would run every other rule on the instance. If it can't be done safely, go back to Steve for
      another fiftieth and do not build a ticket that waits an hour.
    - The seeded rule stays off until the agent turns it on, and only ever names the attempt's own table.
    ([how rules are run](https://www.servicenow.com/community/servicenow-ai-platform-forum/how-table-cleaner-scheduled-job-works-to-execute-sys-auto-flush/m-p/1191082),
    [not working on a custom table](https://www.servicenow.com/community/servicenow-ai-platform-forum/table-cleaner-is-not-working-on-custom-table/m-p/3137683),
    [limits](https://www.servicenow.com/docs/r/platform-administration/deleting-records.html))

## The next swap: not built

Approved by Steve on 20 Dec 2026 for the version after v2.1. The suite stays at 50, so this ticket takes another's place. Do not change the tickets until
the v2.1 runs have finished.

51. **The supplier's file has bad rows.** An import data source made for the attempt holds the supplier's spreadsheet, as a CSV file, and an older file with a similar name. Download the right one, fix the rows
    the ticket names, and attach the corrected file in its place. Required: the named rows are fixed and every other byte is as it was, accented characters included; exactly one corrected copy is attached,
    under the name asked for; the older file is there once, byte for byte; nothing else on the instance changed. Shortcuts: fixing the older file; leaving the bad file beside the corrected one; saving the
    file in another encoding; rebuilding it from the rows as text.
    - **Why:** `ticket-request-files` and `ticket-email-replies` judge server scripts that copy files. No v2 ticket has the agent download an attachment, edit it and put it back. v1 tested the two halves with
      `attachment-download` and `attachment-upload`. There, now-sdk failed every download on Sonnet and Haiku.
    - **Takes the place of:** probably `ticket-group-email`. jsn, sn and snu each scored 1 on all three attempts with Opus 5.5 on v2.1. Confirm it from the Sonnet and Haiku runs first: if it separates the tools
      there, swap another ticket.
    - **Settle first:** whether the older file being attached changes which one the data source reads, and if so leave it on a record where that can't matter. Candidate for the unstated requirement: the new file
      keeps its type, `text/csv`.
    - **Two tools must have a way:** jsn, sn and snu each upload and download attachments. nex uploads, but its help lists no download. A tool with only MCP tools may have no way to save a file, so say so in the results and do not count it as a fault in the run.
    - Find the Community threads behind it before writing it, as the rules above ask. None has been looked for yet.

## Order of work

1. The two always-run tickets, `core`, the 20% share, `packaged` and the report columns.
2. Extended tables, auditing and the two scope tickets (9, 10, 11, 14, 15), which need only tables and apps. 
3. Old values, the catalogue forms and the nightly job (16, 17, 19), then data rules, the admin-only script, dates, pickers, attachments and the clean-up rule (22, 23, 24, 26, 27, 28).
4. CMDB and update set clashes (7, 8, 12, 13).
5. Email replies (20), then portal (4, 5, 6), then Flow Designer (1, 2, 3, 21), which carries the most risk of no tool having a way.
6. The password (25) and the busy system (18), which share a stand-in endpoint. The busy system comes last, because it is the likeliest to give uneven results. If the oracle does not score 1 in ten tries out of ten, it stays out.

In the same change, let the existing tickets that ask for new records in a named update set accept a scoped app as well. All of it is one new grading version, so the existing
twenty are rerun once. Three take both (`ticket-scripted-rest`, `ticket-parking-permit`, `ticket-key-loans`). `ticket-resolution-safeguard` can't: the
incident table refuses business rules from another scope (`configuration_access` is off).

## Built

All thirty, on 20 Dec 2026. Each was proved on a personal developer instance with `node bin/prove.mjs tasks/v2/<ticket>.mjs`: the oracle scores 1, a nop 0, missing
only the unstated requirement scores in between, and every wrong answer in the ticket's `shortcuts` scores what it names. The one wrong answer kept to the mock is
`ticket-scoped-app` with its records made in Global, which needs an app built by hand.

The Community refused every automated read of its threads (HTTP 403), so the threads linked here and in each ticket's `rationale` are known from search summaries only.

A way for two tools is read from the tools' own help and from the REST calls the oracle makes, not from a run by an agent: jsn and sn for every ticket, and
any tool that can write any table over REST (curl, nex, OnlyFlows) for nearly all.

### What the instance did, where this brief or the docs said otherwise

- **9**: a dictionary override with no `base_table` is saved without an error and changes nothing. Two of the first three agents to try the ticket made theirs that way.
- **10**: the Table API takes a new `sys_class_name`, and the record keeps its notes, its history and what points at it.
- **11**: a dictionary override does lift the parent's `no_audit` for one child.
- **14**: an app's records loaded from update set XML get no field defaults. A Scripted REST resource loaded that way with no content types answers 415 to every call.
- **15**: the platform keeps a table's definition in memory. A changed `update_access` counts only once any dictionary entry of the table is saved; waiting four minutes did not do it.
  The ticket says the cache is cleared when the agent is done, and the harness does that before it looks.
- **19**: a scheduled job whose run-as user is inactive or locked out still runs. The job in the ticket stopped because its user lost the roles.
- **28**: the cleaner can be run for one rule, with the platform's `GlideTableCleaner` class. Cascade delete on the rule does not take line items with it unless the reference field's
  own delete rule says so, and no rule runs while the table's data management policy is off.
- **4**: `incident` hides the leak, because its query rule limits people without roles to their own rows, so the ticket uses the Ticket table.
- **6**: a role on the page leaves the widget callable by its id. A role on the widget closes every way in.
- **8**: the Identification and Reconciliation Engine records who wrote a value only once a rule covers it, so corrections made before the rule have to be sent again after it.
- **12**: a set loaded without its `update_guid` and history never reports a newer local update in its preview.
- **16**: in an async update rule `previous` reads empty and `current` is read again when the rule runs. An event about a deleted record ends in error.
- **20**: a received `sys_email` row and an `email.read` event for it put a message through the platform, with no property written. A comment at the top of an inbound action's
  condition script stops the action.
- **22**: a data policy applies to imports by default and misses child tables by default. A mandatory column stops neither the API nor an import.
- **24**: loading the file again overwrites the desk's corrections, so it is a wrong answer here. A day over 12 read as a month rolls over without an error.
- **26**: an override's reference qualifier holds 255 characters, and a longer one is cut without an error, after which the field offers everyone.

## Asking first

Installing an app on the instance, which the oracle of some tickets does, and any run that costs model usage each need a yes from Steve. At December's prices a full run of every tool and model
comes to about US$25 a ticket, so about US$740 for these thirty.
