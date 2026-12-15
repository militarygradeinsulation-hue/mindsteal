import { createRoot } from "react-dom/client";
import { ReportReadingTools } from "../../src/components/mp/report-reading-tools";
import { QualificationCheck } from "../../src/components/mp/qualification-check";
import "../../src/styles.css";
createRoot(document.getElementById("root")!).render(<main className="mx-auto max-w-5xl p-5">
  <h1>Report UI verification</h1>
  <div className="ms-report-body space-y-8">
    <section id="conversion" className="ms-report-section"><h2>Sales conversion</h2><p>Lead stage A converts at 18% of qualified requests.</p><p>Proposal stage B converts at 32% of qualified requests.</p></section>
    <section id="narrative" className="ms-report-section"><h2>Executive summary</h2><p>Professional sources describe a preference for detailed examples before decisions.</p><p>This claim has not been verified with internal records and remains uncertain.</p></section>
    <section id="process" className="ms-report-section"><h2>Implementation plan</h2><p>First verify ownership in the current CRM workflow before making changes.</p><p>Then review the records and test the next stage of handoffs.</p></section>
    <section id="sources" className="ms-report-section"><h2>Evidence sources</h2><p>These source pages are cited in the section for further verification.</p><a href="https://one.example/a">Source A</a><a href="https://one.example/b">Source B</a><a href="https://two.example/c">Source C</a></section>
    <ReportReadingTools refreshKey="fixture" />
  </div>
  <div id="qualification"><QualificationCheck /></div>
</main>);