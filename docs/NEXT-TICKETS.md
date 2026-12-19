# The next v2 tickets

Seventeen tickets to add to the twenty in [TICKETS.md](TICKETS.md), confirmed one by one by Steve on 20 Dec 2026. Two of them
run on every execution and carry a fixed share of the score. This page is the brief for whoever writes them.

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
  edited. A ticket that makes a table holds the `schema` lock and one that commits or installs holds `deploy`.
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

- `core: true` on the ticket. `--sample N` always includes both, so `--sample 10` is these two and eight others. `--sample 2` is the two alone.
- Together they are 20% of the score, 10% each, whatever the size of the run: `0.2 x mean(core) + 0.8 x mean(the rest)`. A fixed share keeps a
  run of 10 comparable with a run of 50, where a multiplier would not.
- In a run of ten that makes each count the same as any other ticket; at 20 tickets it is 2.3 times and at 37 about 4.4 times.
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

## Order of work

1. The two always-run tickets, `core`, the 20% share, `packaged` and the report columns.
2. Extended tables, auditing and the two scope tickets (9, 10, 11, 14, 15), which need only tables and apps.
3. CMDB and update set clashes (7, 8, 12, 13).
4. Portal, then Flow Designer (4, 5, 6, 1, 2, 3), which carry the most risk of no tool having a way.

In the same change, let the existing tickets that ask for new records in a named update set accept a scoped app as well. All of it is one new grading version, so the existing
twenty are rerun once.

## Asking first

Installing an app on the instance, the oracle of any ticket that installs one included, and any run that costs model usage both need a yes from Steve. At December's prices a full run of every tool and model
comes to about US$25 a ticket, so about US$420 for these seventeen.
