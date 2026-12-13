# Private review pilot

This optional service runs on one workstation with Node.js 22.13 or newer and its built-in SQLite module. It uses synthetic records exclusively. The static console and mobile app have no connection to it. Every decision records a review action. None commands equipment, posts inventory, approves product release or contacts a customer.

## Start locally

Run these commands from the repository root in a private terminal.

```powershell
node pilot/test.mjs
node pilot/server.mjs init
node pilot/server.mjs
```

Initialization prints four random local bearer tokens once. Keep them private and out of shell history, screenshots, tickets and commits. The service stores hashes, a synthetic sample clock and the SQLite file in the user's home directory under `.terminal-network-pilot`. An optional `PILOT_HOME` must point outside the project. Use a directory restricted to the workstation user. Initialization refuses to overwrite existing credentials. To start an independent practice run, choose a fresh private directory and initialize it.

The server binds to `127.0.0.1:4786` and accepts local API clients. It rejects browser origins, unexpected hosts and missing authentication. Do not proxy it or expose it to a network. Stop with Ctrl+C.

| Identity | Scope | Permitted review actions |
| --- | --- | --- |
| operator-a | DEMO-A | Read, acknowledge, hold |
| reviewer-a | DEMO-A | Read, acknowledge, hold, close another user's review |
| reader-b | DEMO-B | Read |
| reviewer-b | DEMO-B | Read, acknowledge, hold, close another user's review |

DEMO-B deliberately starts with a stale observation and only one writer, so it demonstrates a blocked closure. Use DEMO-A for the two-person workflow.

## Exercise the workflow

In a second PowerShell window, use the operator-a credential when prompted. The commands read the current source snapshot and record a local hold for the first example receipt.

```powershell
$root = 'http://127.0.0.1:4786/v1/sites/DEMO-A'
$secret = Read-Host 'Pilot token' -AsSecureString
$headers = @{ Authorization = 'Bearer ' + [Net.NetworkCredential]::new('', $secret).Password }
$snapshot = Invoke-RestMethod "$root/observations" -Headers $headers
$snapshot
$case = $snapshot.cases[0]
$headers['Idempotency-Key'] = [guid]::NewGuid().ToString()
$decision = @{
  caseId = $case.id
  expectedVersion = $case.version
  observationId = $snapshot.id
  action = 'hold'
  reason = 'variance'
} | ConvertTo-Json
Invoke-RestMethod "$root/decisions" -Method Post -Headers $headers -ContentType 'application/json' -Body $decision
Invoke-RestMethod "$root/journal" -Headers $headers
Invoke-RestMethod "$root/weekly" -Headers $headers | ConvertTo-Json -Depth 7
Remove-Variable headers,secret
```

For an independent closure, repeat the example with reviewer-a. Read a fresh snapshot first. Change the action to `close-review` and the reason to `records-reviewed`. Generate a new key for each new intent. Keep the original key and identical fields when retrying a lost response.

| Route under `/v1/sites/{site}` | Method | Result |
| --- | --- | --- |
| `/observations` | GET | Synthetic source, capture time, age, freshness, cases and current versions |
| `/decisions` | POST | Appends an event for `acknowledge`, `hold` or `close-review` |
| `/journal` | GET | Site events in commit order, including reviewer, role, version and source reference |
| `/weekly` | GET | Paired route results, combined totals, changes and excluded routes |

Permitted reasons for acknowledgement or hold are `variance`, `delivery-delay` and `awaiting-records`. The API rejects extra fields and free-form notes. Acknowledgement and hold are allowed on stale data. Review closure requires a fresh observation, a prior open review and an actor different from the last writer. It remains a simulation of review, with no external verification of evidence.

The adapter reads a local synthetic clock. A refresh or server restart preserves the original observation time. At 900 seconds an observation is stale. A future timestamp reports `clock-error`. Both block closure. Run `node pilot/server.mjs sample` in a separate terminal to generate a new synthetic capture, then fetch the new snapshot. The B fixture always simulates a one-hour source delay.

The database checks the actor, site and key for retries inside a transaction. A successful append returns 201. An identical replay returns 200 with the original event. Conflicting keys, versions or observation references return 409. Reload before reconsidering a conflicting decision. SQLite triggers block event updates and deletes. A workstation administrator still controls the database files. A production pilot would need managed identity, independent data retention, access review, trusted source integration, recovery tests and a documented human approval process.

## Interpret the weekly comparison

The example pairs the weeks beginning 23 and 30 November 2026 in WIB. Only matching site, route, product and shift combinations contribute. The new DEMO-A night route is shown as excluded. The trial-minus-baseline change is descriptive. It cannot establish causation.

| Measure | Computation |
| --- | --- |
| Service | On-time, in-full orders divided by all orders due. Changes are percentage points. |
| Outage | Sum of route-minutes unavailable. Overlapping route interruptions each contribute. |
| Gate turnaround P90 | Nearest-rank 90th percentile of all matched gate visits in minutes. |
| Unnetted variance | Each receipt contributes its absolute difference in kL. Gains and losses remain separate. |
| Cost per accepted kL | Total modeled logistics cost in IDR divided by total accepted kL. |

For DEMO-A, matched service stays at 85%. Outage falls from 103 to 68 route-minutes and P90 falls from 102 to 98 minutes. Unnetted variance falls from 0.24 to 0.19 kL. Cost rises from 50,498.94 to 50,955.41 IDR per accepted kL. The West route loses ten service points. The per-route view makes that trade-off visible.

## Test coverage

`node pilot/test.mjs` creates disposable credentials and a temporary database. It exercises authorization, observation age, stale closure, concurrent retries, conflicting versions, persistence across restarts, database append restrictions and matched-route arithmetic. If the environment denies loopback connections, it reports `in-process` and runs the same HTTP handler with request streams. Run on an unrestricted local workstation for a complete socket check.
