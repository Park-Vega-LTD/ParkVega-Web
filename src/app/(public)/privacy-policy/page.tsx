import type { Metadata } from "next";

import { PageHero } from "@/components/parkvega/page-hero";
import { ADDRESS, DEFAULT_OG_IMAGE, EMAIL, PHONE_DISPLAY, PHONE_E164 } from "@/lib/site";

/**
 * Park Vega's privacy policy, from "Park Vega Waterpark Privacy Policy
 * 1.12.2026.docx" (effective 1 December 2026), with these corrections:
 * the rights section points to Section 14 (Contact Us), the contact block is
 * addressed to the Data Protection Officer, address / email / phone come from
 * lib/site.ts (the document had two addresses and info@parkvega.com), the
 * closing note points to Section 11 instead of a Cookie Policy that doesn't
 * exist, card details are described as handled by the payment providers, and
 * marketing cookies as used only when advertising runs. Keep the document and
 * this page in step.
 */

const TITLE = "Privacy Policy | Park Vega Waterpark";
const DESCRIPTION =
  "How Park Vega Waterpark collects, uses, shares and protects your personal data, and your rights under the Nigeria Data Protection Act 2023.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/privacy-policy" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/privacy-policy", type: "website", images: [DEFAULT_OG_IMAGE] },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
};

type Labelled = { label: string; text: string };

function LabelledList({ items }: { items: Labelled[] }) {
  return (
    <ul className="mt-4 grid list-disc gap-2 pl-6 marker:text-primary">
      {items.map((item) => (
        <li key={item.label}>
          <strong className="font-semibold text-foreground">{item.label}:</strong> {item.text}
        </li>
      ))}
    </ul>
  );
}

function PlainList({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 grid list-disc gap-2 pl-6 marker:text-primary">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28">
      <h2 id={`${id}-title`} className="text-2xl font-semibold text-foreground">
        {title}
      </h2>
      <div className="mt-3 grid gap-3">{children}</div>
    </section>
  );
}

const DATA_COLLECTED = [
  {
    category: "Identity and Contact Data",
    examples: "Name, phone number, email address, date of birth, sex, contact address",
    context: "Ticket purchases, bookings, inquiries, event registrations",
  },
  {
    category: "Transaction and Payment Data",
    examples:
      "Payment card details (processed by our payment providers, Flutterwave and Paystack; we do not store full card numbers), electronic wrist band wallet top-ups, transaction records",
    context: "Purchases at entry, food, and retail outlets",
  },
  {
    category: "Marketing, Safety and Security Data",
    examples: "CCTV footage, photographs, locker usage records, incident reports",
    context: "Marketing, Safety monitoring, security of premises, accident investigation",
  },
  {
    category: "Health Data (where necessary)",
    examples: "Medical information relevant to safety (e.g., injuries, allergies)",
    context: "First aid, emergency response, incident management",
  },
  {
    category: "Website and Technical Data",
    examples: "IP address, browser type, device identifiers, cookie data",
    context: "Website analytics, improving user experience",
  },
  {
    category: "Visit and Usage Data",
    examples: "Ticket validation, ride usage, entry/exit times",
    context: "Operational management, capacity planning, security",
  },
];

const RIGHTS = [
  {
    right: "Right to be Informed",
    meaning:
      "You have the right to know what personal data we collect, why we collect it, how long we keep it, and with whom we share it. This Privacy Policy fulfils that obligation.",
  },
  {
    right: "Right to Access",
    meaning: "You may request a copy of the personal data we hold about you, together with information about how it is processed.",
  },
  {
    right: "Right to Rectification",
    meaning: "You may ask us to correct any inaccurate or incomplete personal data we hold about you. We will rectify errors without undue delay.",
  },
  {
    right: "Right to Erasure (“Right to be Forgotten”)",
    meaning:
      "You may request that we delete your personal data where there is no longer a lawful basis for retaining it, or where you have withdrawn consent and no other lawful basis applies.",
  },
  {
    right: "Right to Restrict Processing",
    meaning: "You may ask us to restrict the processing of your personal data (e.g., while we verify accuracy or assess an objection).",
  },
  {
    right: "Right to Object to Processing",
    meaning:
      "You may object to processing based on legitimate interests or direct marketing. We will stop processing unless we can demonstrate compelling legitimate grounds.",
  },
  {
    right: "Right to Data Portability",
    meaning:
      "Where processing is based on consent or contract and carried out by automated means, you may request your data in a structured, commonly used, machine-readable format.",
  },
  {
    right: "Right to Withdraw Consent",
    meaning: "Where we rely on consent, you may withdraw it at any time. Withdrawal does not affect the lawfulness of processing before withdrawal.",
  },
  {
    right: "Right to Lodge a Complaint",
    meaning: "You have the right to lodge a complaint with the Nigeria Data Protection Commission (NDPC) if you believe your rights have been infringed.",
  },
  {
    right: "Right Regarding Automated Decision-Making",
    meaning:
      "You have the right not to be subject to decisions based solely on automated processing (including profiling) that produce legal or similarly significant effects, and to request human intervention.",
  },
];

const tableClass = "mt-4 w-full min-w-[36rem] border-collapse text-left text-sm";
const thClass = "border-b border-border bg-ocean-soft px-4 py-3 font-semibold text-foreground";
const tdClass = "border-b border-border px-4 py-3 align-top";

export default function PrivacyPolicyPage() {
  return (
    <>
      <PageHero
        eyebrow="Legal"
        title="Privacy Policy."
        description="How Park Vega Waterpark collects, uses, shares and protects your personal data. Effective Date: 1st December 2026."
        ticketCta={false}
      />

      <article className="mx-auto grid max-w-3xl gap-10 px-4 py-16 leading-relaxed text-muted-foreground sm:px-6">
        <div className="grid gap-3">
          <p className="font-semibold text-foreground">Effective Date: 1st December 2026</p>
          <p>
            This Privacy Policy explains how Park Vega Waterpark (“Park Vega,” “we,” “us,” or “our”) collects, uses,
            discloses, and safeguards your personal data when you visit our waterpark, use our website
            (www.parkvegawaterpark.com), or otherwise interact with our services. We are committed to processing your
            personal data in accordance with the Nigeria Data Protection Act 2023 (NDPA) and the General Application and
            Implementation Directive (GAID) 2025.
          </p>
          <p className="rounded-2xl bg-ocean-soft p-4 text-foreground">
            We collect only the personal data we need to run the waterpark safely, including for tickets, payments,
            safety and security, and customer service. We do not sell your personal data. You have the right to access,
            correct, erase, and object to our use of your data.
          </p>
          <p>
            This policy applies to all visitors, ticket purchasers, guests, and users of our facilities and digital
            platforms. By visiting Park Vega Waterpark or using our services, you acknowledge that you have read and
            understood this Privacy Policy.
          </p>
        </div>

        <Section id="who-we-are" title="1. Who We Are (Data Controller)">
          <p>Park Vega Waterpark is the data controller responsible for your personal data. Our principal place of business is:</p>
          <address className="not-italic text-foreground">
            Park Vega Waterpark
            <br />
            {ADDRESS}, Nigeria
            <br />
            Website: www.parkvegawaterpark.com
          </address>
          <p>We are required under the NDPA to demonstrate accountability and a duty of care in respect of all personal data we process.</p>
        </Section>

        <Section id="principles" title="2. Data Protection Principles We Follow">
          <p>
            In processing your personal data, we adhere strictly to the principles set out in Section 24 of the NDPA and
            elaborated in the GAID. Specifically, we ensure that personal data is:
          </p>
          <PlainList
            items={[
              "Processed fairly, lawfully, and transparently;",
              "Collected for specified, explicit, and legitimate purposes and not further processed in a manner incompatible with those purposes;",
              "Adequate, relevant, and limited to the minimum necessary for the purposes for which it is collected;",
              "Retained for no longer than is necessary to achieve the lawful bases for processing;",
              "Accurate, complete, not misleading, and kept up to date where necessary;",
              "Processed in a manner that ensures appropriate security, including protection against unauthorised or unlawful processing, access, loss, destruction, or damage.",
            ]}
          />
          <p>
            We also uphold the principles of confidentiality, integrity, and availability of personal data through
            appropriate technical and organisational measures.
          </p>
        </Section>

        <Section id="data-we-collect" title="3. Personal Data We Collect">
          <p>
            We collect only the minimum personal data necessary to provide our waterpark services safely and efficiently.
            The categories of data we may collect include:
          </p>
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Category</th>
                  <th scope="col" className={thClass}>Examples of Data</th>
                  <th scope="col" className={thClass}>Context</th>
                </tr>
              </thead>
              <tbody>
                {DATA_COLLECTED.map((row) => (
                  <tr key={row.category}>
                    <th scope="row" className={`${tdClass} font-semibold text-foreground`}>{row.category}</th>
                    <td className={tdClass}>{row.examples}</td>
                    <td className={tdClass}>{row.context}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            We do not routinely collect sensitive personal data, such as biometric data or data about religious beliefs,
            and we collect it only where strictly necessary for safety or legal reasons. The main exception is health
            information (for example, injuries or allergies), which we collect only for first aid, emergency response,
            and incident management. Where we collect data about children, we do so only with verifiable parental or
            guardian consent, in line with the NDPA’s heightened protections for vulnerable data subjects.
          </p>
        </Section>

        <Section id="lawful-bases" title="4. Lawful Bases for Processing">
          <p>
            We process your personal data only where a lawful basis exists under Section 25 of the NDPA. The lawful bases
            we rely on include:
          </p>
          <LabelledList
            items={[
              { label: "Consent", text: "Where you have given clear, affirmative consent (e.g., for marketing communications, optional cookies, or photography for promotional purposes). You may withdraw consent at any time." },
              { label: "Contract", text: "Where processing is necessary to fulfil a contract with you (e.g., issuing tickets, providing access to the waterpark, honouring bookings)." },
              { label: "Legal Obligation", text: "Where we are required to process data to comply with Nigerian law (e.g., safety regulations, tax obligations, responding to lawful requests from authorities)." },
              { label: "Vital Interests", text: "Where processing is necessary to protect your life or safety (e.g., emergency medical response)." },
              { label: "Legitimate Interests", text: "Where processing is necessary for our legitimate interests (e.g., securing our premises, preventing fraud, improving services), provided such interests do not override your rights and freedoms." },
            ]}
          />
          <p>
            The GAID requires that purposes be specified (declared and exact), explicit (free from ambiguity), and
            legitimate (bona fide and lawful). We have defined each purpose for which we collect data and will not process
            your data for incompatible new purposes without a new lawful basis.
          </p>
        </Section>

        <Section id="purposes" title="5. Purposes of Processing">
          <p>We collect and process your personal data for the following specified, explicit, and legitimate purposes:</p>
          <LabelledList
            items={[
              { label: "Admission and Access Management", text: "Issuing tickets and electronic wristbands, validating entry, managing locker allocations, and administering the digital wallet system within the park." },
              { label: "Safety and Security", text: "Monitoring the park via CCTV, managing crowd safety, investigating incidents, providing first aid, and ensuring the physical security of guests and property." },
              { label: "Payment Processing", text: "Processing ticket purchases, wristband top-ups, and payments at food, beverage, and retail outlets." },
              { label: "Customer Service and Communication", text: "Responding to inquiries, managing bookings, sending service-related notifications (e.g., booking confirmations, safety alerts), and handling complaints." },
              { label: "Marketing and Promotions (with consent)", text: "Sending information about events, offers, and promotions, where you have opted in. You can unsubscribe at any time." },
              { label: "Website Improvement and Analytics", text: "Analysing website traffic and usage patterns to improve our digital services and user experience." },
              { label: "Legal and Regulatory Compliance", text: "Complying with applicable Nigerian laws, responding to lawful requests from regulators or law enforcement, and maintaining records as required by law." },
              { label: "Event and Party Management", text: "Organising and managing private events, parties, and group bookings, including coordinating with you and your guests." },
            ]}
          />
          <p>
            We will not use your personal data for automated decision-making that produces legal or similarly significant
            effects without ensuring appropriate safeguards, including the right to human intervention.
          </p>
        </Section>

        <Section id="your-rights" title="6. Data Subject Rights">
          <p>
            Under Sections 34–38 of the NDPA, you have the following rights in relation to your personal data. These
            rights are exercisable free of charge, and we will respond to your request within a reasonable time (generally
            within one month):
          </p>
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Right</th>
                  <th scope="col" className={thClass}>What It Means</th>
                </tr>
              </thead>
              <tbody>
                {RIGHTS.map((row) => (
                  <tr key={row.right}>
                    <th scope="row" className={`${tdClass} w-1/3 font-semibold text-foreground`}>{row.right}</th>
                    <td className={tdClass}>{row.meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            To exercise any of these rights, please contact our Data Protection Officer using the details in{" "}
            <a href="#contact" className="font-semibold text-primary-ink underline-offset-2 hover:underline">Section 14</a>.
            We may need to verify your identity before actioning your request. If we cannot comply with your request, we
            will explain why.
          </p>
        </Section>

        <Section id="retention" title="7. Retention of Personal Data">
          <p>
            We retain personal data only for as long as necessary to achieve the purposes for which it was collected, or
            as required by law. Our retention periods are guided by the following principles:
          </p>
          <LabelledList
            items={[
              { label: "Ticket and transaction records", text: "Retained for the period necessary to resolve payment disputes and comply with tax and accounting obligations." },
              { label: "CCTV footage", text: "Retained for a limited period (typically 30–90 days) unless required for an ongoing investigation or legal proceeding." },
              { label: "Health and incident records", text: "Retained for the period necessary to comply with safety regulations and defend against legal claims." },
              { label: "Marketing data", text: "Retained until you withdraw consent or unsubscribe." },
              { label: "Website analytics data", text: "Retained in aggregated or de-identified form for service improvement." },
            ]}
          />
          <p>
            Once the retention period expires, we will securely delete, destroy, or irreversibly anonymise the data in
            accordance with the GAID’s requirement that any residue not needed be properly destroyed or de-identified.
            Our data retention policy is available to data subjects on request.
          </p>
        </Section>

        <Section id="sharing" title="8. Sharing and Disclosure of Personal Data">
          <p>We may share your personal data with third parties only where necessary and lawful. The categories of recipients include:</p>
          <LabelledList
            items={[
              { label: "Service Providers and Processors", text: "Companies that provide services on our behalf, such as payment processors, ticketing platforms, IT hosting providers, security firms, and marketing platforms. We enter into data processing agreements with such providers to ensure they process your data only on our instructions and with appropriate safeguards." },
              { label: "Professional Advisers", text: "Lawyers, auditors, insurers, and consultants where necessary for the operation of our business." },
              { label: "Event Partners", text: "Where you book a private event or party, we may share relevant details with caterers, entertainers, or equipment providers involved in your event, with your knowledge." },
              { label: "Regulators and Law Enforcement", text: "Where required by law, court order, or regulatory directive (e.g., the NDPC, police, or safety authorities)." },
              { label: "Business Transfers", text: "In the event of a merger, acquisition, or sale of assets, personal data may be transferred to the successor entity, subject to equivalent protections." },
            ]}
          />
          <p>
            We do not sell your personal data to third parties. Where we transfer personal data outside Nigeria, we will
            ensure that the transfer complies with the NDPA’s cross-border transfer requirements (Sections 41–42) and the
            GAID, including appropriate safeguards such as standard contractual clauses or adequacy determinations.
          </p>
        </Section>

        <Section id="security" title="9. Security of Personal Data">
          <p>
            We take the security of your personal data seriously. In accordance with Section 24(1)(f) of the NDPA and the
            GAID, we implement appropriate technical and organisational measures to protect personal data against
            unauthorised or unlawful processing, access, loss, destruction, damage, or any form of data breach. These
            measures include:
          </p>
          <LabelledList
            items={[
              { label: "Access controls", text: "Restricting access to personal data to authorised personnel on a need-to-know basis." },
              { label: "Encryption and secure storage", text: "Protecting payment data and sensitive records with encryption and secure storage protocols." },
              { label: "Staff training", text: "Periodic data privacy and security training for all employees and contractors." },
              { label: "Physical security", text: "CCTV, secure lockers, and controlled access to areas where personal data is stored." },
              { label: "Incident response", text: "A documented data breach response procedure to contain and remediate any security incident." },
            ]}
          />
          <p>
            We assess risks to personal data in accordance with Section 39 of the NDPA and, where required, conduct Data
            Privacy Impact Assessments (DPIAs) for high-risk processing activities.
          </p>
        </Section>

        <Section id="breach-notification" title="10. Data Breach Notification">
          <p>In the event of a personal data breach that is likely to result in a risk to your rights and freedoms, we will:</p>
          <PlainList
            items={[
              "Notify the NDPC within 72 hours of becoming aware of the breach, describing the nature of the breach, the categories and approximate number of data subjects and records concerned, and the measures taken or proposed to address it.",
              "Notify affected data subjects without undue delay where the breach is likely to result in a high risk to their rights and freedoms, in clear and plain language, explaining the nature of the breach and the steps they can take to protect themselves.",
            ]}
          />
          <p>We maintain an internal breach register and will cooperate fully with the NDPC in any investigation.</p>
        </Section>

        <Section id="cookies" title="11. Cookies and Website Tracking">
          <p>
            Our website uses cookies and similar tracking technologies to improve your browsing experience, analyse site
            traffic, and personalise content. Cookies are small text files stored on your device that help us remember
            your preferences and understand how you interact with our site.
          </p>
          <p>We use the following categories of cookies:</p>
          <LabelledList
            items={[
              { label: "Strictly Necessary Cookies", text: "Required for the website to function (e.g., security, session management). These cannot be disabled." },
              { label: "Analytics Cookies", text: "Help us understand how visitors use our website (e.g., Google Analytics). These are used only with your consent." },
              { label: "Marketing Cookies", text: "Used to deliver relevant advertisements and track campaign effectiveness. These are set only when we run advertising campaigns that need them, and only with your consent." },
            ]}
          />
          <p>
            You can manage your cookie preferences through your browser settings or our cookie consent banner.
            Withdrawing consent for cookies will not affect the lawfulness of processing based on consent before
            withdrawal.
          </p>
        </Section>

        <Section id="children" title="12. Children’s Privacy">
          <p>
            Park Vega Waterpark welcomes families and children. We recognise that children require heightened protection
            under the NDPA, and we process children’s personal data only where:
          </p>
          <PlainList
            items={[
              "We have verifiable consent from a parent or legal guardian;",
              "Processing is necessary for the safety of the child while at the waterpark (e.g., lost child procedures, medical emergencies);",
              "Processing is required by law.",
            ]}
          />
          <p>
            We do not knowingly collect personal data from children for marketing purposes without parental consent. If
            you believe we have collected data from a child without proper consent, please contact our DPO immediately.
          </p>
        </Section>

        <Section id="changes" title="13. Changes to This Privacy Policy">
          <p>
            We may update this Privacy Policy from time to time to reflect changes in our practices, technology, legal
            requirements, or regulatory guidance. When we make material changes, we will:
          </p>
          <PlainList
            items={[
              "Post the updated policy on our website with a revised “Last Updated” date;",
              "Notify you by email or through a prominent notice at the waterpark where appropriate;",
              "Where required by law, seek your consent to the changes.",
            ]}
          />
          <p>We encourage you to review this Privacy Policy periodically to stay informed about how we protect your personal data.</p>
        </Section>

        <Section id="contact" title="14. Contact Us">
          <p>
            For any questions, requests, or concerns relating to this Privacy Policy or our data processing practices,
            including requests to exercise your rights, please contact our Data Protection Officer:
          </p>
          <address className="rounded-2xl border border-border bg-card p-5 not-italic text-foreground">
            <strong>Data Protection Officer, Park Vega Waterpark</strong>
            <br />
            {ADDRESS}, Nigeria
            <br />
            <a href={`mailto:${EMAIL}?subject=Data%20protection%20request`} className="font-semibold text-primary-ink underline-offset-2 hover:underline">
              {EMAIL}
            </a>
            <br />
            <a href={`tel:${PHONE_E164}`} className="font-semibold text-primary-ink underline-offset-2 hover:underline">
              {PHONE_DISPLAY}
            </a>
            <br />
            Website: www.parkvegawaterpark.com
          </address>
        </Section>

        <p className="border-t border-border pt-6 text-sm">
          This Privacy Policy is issued pursuant to the Nigeria Data Protection Act 2023 and the Nigeria Data Protection
          Act General Application and Implementation Directive (GAID) 2025. It should be read together with{" "}
          <a href="#cookies" className="font-semibold text-primary-ink underline-offset-2 hover:underline">
            Section 11 (Cookies and Website Tracking)
          </a>{" "}
          and any other data protection notices provided at the point of collection.
        </p>
      </article>
    </>
  );
}
