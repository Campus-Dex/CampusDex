import type { Metadata } from 'next'
import { LegalShell, type LegalSection } from '@/components/legal/legal-shell'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'The terms that govern student and organiser use of CampusDex.',
}

const SECTIONS: LegalSection[] = [
  {
    heading: 'Who we are and what CampusDex does',
    body: 'Identify the operating entity, its registered address, and describe the service: campus events, club membership, attendance, certificates and gamified participation. State that institutions and clubs run their own events and CampusDex provides the platform.',
  },
  {
    heading: 'Eligibility and age',
    body: 'Set the minimum age and say how it is verified. Under the DPDP Act a child is anyone under 18 and their data needs verifiable parental consent, so this clause and the signup flow have to agree. State the consequence of a false age declaration: suspension and deletion, not silent retention.',
  },
  {
    heading: 'Your account',
    body: 'The student warrants that their roll number, batch and course details are accurate. Explain that roll number and batch lock after one self-serve change, that administrators can correct locked fields, and that administrators can also change an account email address or reset its password. Disclose these powers rather than leaving students to discover them.',
  },
  {
    heading: 'Acceptable use',
    body: 'Reference the Community Guidelines as binding, rather than restating them here. Cover account sharing, scraping, automated access, and attempts to interfere with scanning or scoring.',
  },
  {
    heading: 'Events, registration and attendance',
    body: 'State that attendance recorded by QR scanning is not an official academic record unless an institution has formally adopted it, and that the institution — not CampusDex — decides what attendance means for credit, eligibility or discipline. Treat presenting another student\u2019s ticket as impersonation and grounds for removal.',
  },
  {
    heading: 'Certificates',
    body: 'Certificates are issued by the organiser or institution; CampusDex delivers them. Make no claim of accreditation, academic credit or equivalence, and give no guarantee that a third party will recognise a certificate. Reserve the right to revoke certificates issued in error or obtained by fraud, and name who decides.',
  },
  {
    heading: 'XP, coins, rewards and the wallet',
    body: 'State that XP and coins have no monetary value, are not property, are not transferable, are not redeemable for cash and are not a payment instrument. Reserve the right to adjust, expire or reverse balances to correct errors or reclaim points obtained by cheating. If rewards ever carry real value, this clause needs revisiting.',
  },
  {
    heading: 'Content you post',
    body: 'Take a non-exclusive licence to host and display posts, comments and feedback, limited to operating the platform and ending when the student deletes the content. Avoid a broad perpetual licence over student work. Confirm the student owns what they post and has the right to post it.',
  },
  {
    heading: 'AI-generated reports',
    body: 'Disclose that event report generation sends participant names, departments and roll numbers to a third-party AI provider outside India. State that output may be inaccurate and must be reviewed by a human before it is used as an official record.',
  },
  {
    heading: 'Suspension and termination',
    body: 'Set out the grounds for suspending or closing an account, notice given, and what happens afterwards to certificates, attendance history and posted content.',
  },
  {
    heading: 'Disclaimers and limitation of liability',
    body: 'Service is provided on an "as is" basis with no uptime guarantee unless a separate institutional agreement says otherwise. Cap liability — with no consumer payments today, a nominal sum or fees paid in the preceding period is the usual approach.',
  },
  {
    heading: 'Changes to these Terms',
    body: 'Describe how changes are notified and what counts as acceptance. Without this clause there is no clean way to update the Terms across the existing user base.',
  },
  {
    heading: 'Governing law and jurisdiction',
    body: 'Name Indian law as governing and specify the courts that have exclusive jurisdiction.',
  },
  {
    heading: 'Contact and grievance redressal',
    body: 'Point to the Grievance Redressal page and repeat the Grievance Officer\u2019s contact details, with the acknowledgement and resolution timelines required by the IT Rules 2021.',
  },
]

export default function TermsPage() {
  return (
    <LegalShell
      title="Terms of Service"
      intro="The agreement between CampusDex and the students, volunteers and organisers who use it."
      sections={SECTIONS}
    />
  )
}
