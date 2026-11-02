# Decision & Evidence Lab: multidisciplinary forensic expansion

The Decision & Evidence Lab is accessible from each saved Mindprint's **Decision lab** tab
and from the full Intelligence Report. All new decision records are explicit,
user-entered professional context saved to that Mindprint in the existing
per-owner vault. The lab does not collect personal-life history, claim to
identify psychological vulnerabilities or automatically decide how to treat
someone in employment or other consequential contexts.

## Actual capabilities

### Decision theory and process reconstruction
Record a professional choice as situation, available alternatives, constraints,
contemporaneous rationale, actual decision, observed outcome, decision date and
source reference. The reconstruction displays missing steps rather than
manufacturing causes. It distinguishes hindsight from what was knowable at the
time. A URL is a reference, not proof of authorship or source verification.

### Intelligence analysis and scientific falsification
Stress-test four observational explanations against role requirements, editorial
ghostwriting, selection effects, company policy and project context. Present
specific questions designed to disprove convenient interpretations. Unknown
means unknown; absence of public evidence does not imply a concealed event.

### Information theory and active investigation
Rank verification activities by their expected investigative value: source
authorship, an actual choice with viable alternatives, role confounders,
counterexamples and recorded outcomes. These are transparent qualitative
priorities, not unvalidated numeric information-gain estimates.

### Source provenance, network science and syndication
Group documents that share the same publication host. If two different
sources repeat an identical cited excerpt, connect their groups into a
potential shared-source family. Treat the family as one clue about possible
syndication, not as proof of shared authorship. Keep an explicit mirrored
passage count.

### Causal inference and counterfactual discipline
Display alternative explanations for a decision rather than attaching
a psychological motive. Ask what would change with altered constraints,
different authority, or additional information. Do not infer cause from a
single correlation or produce invented predictive probabilities.

## Additional high-value methods for later phases

| Discipline | Missing puzzle piece | Data needed | Evidence safeguard |
| --- | --- | --- | --- |
| Bayesian decision theory | Revise forecasts after measured outcomes | Dated predictions and verified results | Calibration on held-out events |
| Process mining | Reveal handoff bottlenecks vs individual blame | Consent-based event logs | Compare across roles and time |
| Organizational network analysis | Map actual decision rights and workflow dependencies | Confirmed reporting/approval records | No inferred friendships |
| Information theory | Ask the question with greatest expected discrimination | Explicit alternatives and expected answers | Score information, not individuals |
| Systems dynamics | Expose reinforcing delay/rework loops | Repeated cycle-time and workflow data | Separate proposed causal arrows from measured ones |
| Behavioral economics | Identify effects of incentives and default options | Documented policies and choices | Test organizational context first |
| Human factors engineering | Examine workload, ambiguity, and tool friction | Voluntary workflow reports | No mental-health inference |
| Signal detection | Evaluate false positive and false negative research claims | Labeled comparison cases | Track error rate, abstain when uncertain |
| Temporal change-point methods | Distinguish true changes from sparse observations | Multiple comparable source periods | Minimum evidence per time window |
| Natural language provenance | Detect repeated or ghostwritten public language | Authorship-confirmed samples | No certainty from stylometry alone |
| Graph theory | Connect source, context, hypothesis, choice, outcome | Provenance-linked case records | Edge semantics and evidence citations |
| Adversarial testing | Proactively challenge the system with misleading or duplicate examples | Synthetic and user-authorized test cases | Red-team before publishing claims |
| Experimental design | Test company intervention effectiveness | Baseline, control/comparison, outcome | No human psychological labels as outcome |
| Knowledge graphs | Distinguish subject, company, event, publication, decision | Explicit entity IDs and time ranges | Prevent namesake merges |
| Metacognition | Have the model explain what it cannot know | Evidence availability and contradictions | Require abstention, not confident filler |

## Engineering notes

1. The decision list is an optional field on Mindprint. No migration for
   existing saved profiles is required; missing lists remain empty.
2. Decision records are validated and capped when read. Saving requires the
   workspace operator to confirm authorization.
3. Updates change the Mindprint's timestamp so the existing owner-scoped
   vault can reconcile changes across devices.
4. Cases are not automatically scored, inserted into original public-source
   evidence, or attributed to the person's psychological identity.
5. All information is designed to support review and collaboration,
   not automated hiring, eligibility, health or manipulation decisions.
6. The full report renders the decision ledger and research guidance but
   never auto-submits a decision form.

Run the repository's existing CI workflows (unit tests, build, TypeScript)
before merging to main and publishing through Lovable.
