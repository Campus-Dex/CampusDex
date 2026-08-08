# 🎓 CampusDex — Official User & Administrator Manual

Welcome to **CampusDex**, the modern, multi-tenant campus operating platform. CampusDex connects students, student clubs, organizers, faculty coordinators, and university administrators into one unified digital ecosystem.

---

## 📌 Table of Contents
1. [Platform Overview & Architecture](#-platform-overview--architecture)
2. [User Roles & Access Levels](#-user-roles--access-levels)
3. [Student Guide: Getting Started](#-student-guide-getting-started)
   - [Account & Subdomain Access](#1-account--subdomain-access)
   - [Campus Feed & Discussions](#2-campus-feed--discussions)
   - [Clubs & Communities](#3-clubs--communities)
   - [Event Registration & QR Check-In](#4-event-registration--qr-check-in)
   - [Gamified XP, Ranks & Campus Coins](#5-gamified-xp-ranks--campus-coins)
   - [Digital Student Portfolio & Verified Certificates](#6-digital-student-portfolio--verified-certificates)
4. [Club Organizer & Event Host Guide](#-club-organizer--event-host-guide)
   - [Creating & Managing Events](#1-creating--managing-events)
   - [Scanning QR Attendance](#2-scanning-qr-attendance)
   - [Broadcasting Club Announcements](#3-broadcasting-club-announcements)
5. [University Admin & Faculty Guide](#-university-admin--faculty-guide)
   - [Multi-Tenant Campus Portal Management](#1-multi-tenant-campus-portal-management)
   - [Announcements & Communications](#2-announcements--communications)
6. [Native Push Notifications Setup (PWA)](#-native-push-notifications-setup-pwa)
7. [FAQ & Troubleshooting](#-faq--troubleshooting)

---

## 🌐 Platform Overview & Architecture

CampusDex is built as a **multi-tenant campus platform**. Each university or campus institution gets a dedicated, isolated tenant portal accessible strictly via its official subdomain (e.g., `https://ge.campusdex.com`). Direct path bypass URLs (such as `campusdex.com/portal/ge`) automatically issue an HTTP 301 Permanent Redirect to the official subdomain (`https://ge.campusdex.com`).

* **Frontend**: Next.js 16 App Router + React 19 + Tailwind CSS + Framer Motion.
* **Backend & Database**: Supabase PostgreSQL with real-time subscriptions and Row Level Security (RLS).
* **Infrastructure**: Cloudflare Workers (`@opennextjs/cloudflare`) & Edge Middleware.
* **Asset Storage**: ImageKit CDN for optimized high-resolution image delivery.
* **Push Services**: VAPID Web Push notifications for iOS, Android, and Desktop browsers.

---

## 👥 User Roles & Access Levels

CampusDex operates on strict role-based access control (RBAC):

| Role | Badges | Permissions & Capabilities |
| :--- | :--- | :--- |
| **Student** | 🎓 Student | View feeds, join clubs/communities, register for events, earn XP/CC, claim certificates, build public portfolio. |
| **Club Leader / Organizer** | 🏆 Club Leader | Manage club channels, host events, scan QR attendance codes, issue club announcements. |
| **Faculty Coordinator** | 🏛️ Faculty | Oversee club operations, approve major events, co-host workshops, issue official academic certificates. |
| **University Admin** | 👑 Admin | Institution-wide moderation, configure tenant branding, broadcast campus-wide announcements, manage user roles. |

---

## 🚀 Student Guide: Getting Started

### 1. Account & Subdomain Access
* **Accessing Your Campus**: Navigate directly to your institution's custom subdomain (e.g., `https://ge.campusdex.com`) or search for your campus on `https://campusdex.com/portal` (which redirects you to your official subdomain).
* **Login & Authentication**: Sign up or log in using your college email address. Your profile automatically links to your campus tenant.

### 2. Campus Feed & Discussions (`/feed`)
* **Explore Posts**: Browse student posts, club announcements, and upcoming event highlights.
* **Create Content**: Share updates, photos, project showcases, or event queries.
* **Interaction**: Like, comment, and bookmark posts.

### 3. Clubs & Communities (`/clubs` & `/communities`)
* **Discover Clubs**: Browse categories (Technical, Cultural, Sports, Entrepreneurship, Social Work).
* **Join Communities**: Tap **"Join Club"** to access private channels, member rosters, and internal discussions.

### 4. Event Registration & QR Check-In (`/events`)
* **Event Discovery**: Filter upcoming hackathons, workshops, fests, and guest lectures.
* **Registering**: Click **"Register Now"** to claim your digital ticket.
* **QR Check-In**: 
  1. Go to your registered event page or digital wallet.
  2. Display your unique **QR Pass**.
  3. Show the QR code to the event organizer at the entrance for scanning.
  4. Once scanned, your attendance is marked automatically, and your **XP + Campus Coins (CC)** are credited instantly!

### 5. Gamified XP, Ranks & Campus Coins (`/leaderboard` & `/wallet`)
* **Earning XP & CC**:
  * Attend events: `+100 XP`, `+50 CC`
  * Win event competitions: `+500 XP`, `+250 CC`
  * Join clubs & engage: `+20 XP`
* **Leaderboards (`/leaderboard`)**: Compete with fellow students on the institution leaderboard. Top performers earn seasonal badges.
* **Wallet (`/wallet`)**: View your Campus Coin balance, earned badges, and transaction history.

### 6. Digital Student Portfolio & Verified Certificates (`/profile` & `/verify/[id]`)
* **Student Portfolio**: Your public profile (`/profile/[roll_no]`) displays your verified skills, event participation history, club leadership roles, and badges.
* **Certificate Verification**: Certificates issued through CampusDex carry a cryptographic ID and a public verification link (`/verify/[certificate_id]`) readable by prospective recruiters and LinkedIn connections.

---

## 🎯 Club Organizer & Event Host Guide

### 1. Creating & Managing Events (`/events/create` & `/events/[id]/manage`)
1. Click **"+ Create Event"** from the top header or events page.
2. Fill in details: Event Title, Category, Date/Time, Location, Description, Banner Image, and Max Capacity.
3. Set rewards: Configure XP & Campus Coins awarded upon attendance.
4. Click **"Publish Event"**.

### 2. Scanning QR Attendance
1. Open your event page as an organizer and click **"Manage Event"** -> **"Scan Attendance"**.
2. Point your phone or laptop camera at the attending student's QR Pass.
3. The system validates the registration, marks attendance in real-time, and auto-issues XP + Certificates.

### 3. Broadcasting Club Announcements
* Navigate to your Club Page -> **"Announcements"** -> **"New Broadcast"**.
* Send push notifications to all subscribed club members instantly.

---

## 🏛️ University Admin & Faculty Guide

### 1. Multi-Tenant Campus Portal Management
* Customize your university portal with custom primary & secondary branding colors, institutional logo, and default portal domain (`x-tenant-slug`).

### 2. Announcements & Communications (`/admin/communications`)
* Broadcast official campus updates, emergency notices, or academic schedules directly to all registered students via web push notifications and banner alerts.

---

## 🔔 Native Push Notifications Setup (PWA)

CampusDex supports **PWA Web Push Notifications** on iOS, Android, and Desktop:

1. **Enabling Notifications**:
   * Tap the **Notification Bell 🔔** in the top right header.
   * Click **"Enable"** under *"Get native push notifications"*.
   * Click **"Allow"** when prompted by your browser.
2. **iPhone / iPad (iOS) Setup**:
   * Open `https://campusdex.com` in **Safari**.
   * Tap **Share** -> **"Add to Home Screen"**.
   * Open the CampusDex app icon from your home screen -> Tap **Notification Bell 🔔** -> **Enable**.

---

## ❓ FAQ & Troubleshooting

* **Q: Why am I not receiving push notifications?**  
  *Ensure you are accessing `https://campusdex.com` (HTTPS required) and clicked "Allow" in browser permissions.*

* **Q: How are certificates verified?**  
  *Every certificate has a unique URL `/verify/[id]` which displays the authentic issue timestamp, issuer name, student roll number, and verification badge.*

* **Q: Can one student belong to multiple campuses?**  
  *CampusDex automatically scopes your experience based on your institution subdomain (`tenant_slug`), ensuring data privacy and localized feeds.*

---

*© 2026 CampusDex. All rights reserved. Created by Harshit Kumar.*
