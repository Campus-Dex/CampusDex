import type { Metadata } from 'next'
import { LegalShell, type LegalSection } from '@/components/legal/legal-shell'

export const metadata: Metadata = {
  title: 'Community Guidelines',
  description: 'The rules for posting, commenting and taking part on CampusDex.',
}

const SECTIONS: LegalSection[] = [
  {
    heading: 'What these rules cover',
    body: 'State that these guidelines apply to every place a student can publish: posts, comments, club announcements, event feedback, poll responses, profile bios and uploaded images. Confirm they form part of the Terms of Service.',
  },
  {
    heading: 'What you may not post',
    body: 'List prohibited content explicitly. The IT Rules 2021 expect an intermediary to name these categories: content that is defamatory, obscene, invasive of privacy, harassing, hateful, encourages an offence, infringes intellectual property, impersonates another person, or is knowingly false. Add campus-specific rules such as sharing another student\u2019s contact details or ticket QR.',
  },
  {
    heading: 'Reporting content',
    body: 'Describe how a student reports a post, comment or account, what information to include, and what to expect after reporting. This route has to be visible in the product, not only described here.',
  },
  {
    heading: 'What happens when rules are broken',
    body: 'Set out the range of actions: removing content, warning, restricting posting, suspending or closing an account, and withdrawing XP or rewards obtained through prohibited behaviour. Say who decides and on what basis.',
  },
  {
    heading: 'Appeals',
    body: 'Explain how a student challenges a removal or suspension, who reviews it, and the timeline for a response.',
  },
  {
    heading: 'Requests from courts and government',
    body: 'Explain that lawful takedown orders are acted on within the period the IT Rules require, and that account information may be disclosed where the law compels it.',
  },
]

export default function CommunityGuidelinesPage() {
  return (
    <LegalShell
      title="Community Guidelines"
      intro="The rules for what you can post and share on CampusDex, and what happens when they are broken."
      sections={SECTIONS}
    />
  )
}
