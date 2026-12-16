-- ============================================================================
-- H.U ONE (حدباء ون) – Optional Initial Public Content Seed
-- Safe to run once after migrations. Does NOT create any dummy user accounts.
-- To create the first administrator account, run: npm run seed:admin
-- ============================================================================

insert into public.announcements (
  title,
  title_en,
  summary,
  summary_en,
  content,
  content_en,
  is_published,
  is_pinned,
  display_order,
  published_at
)
select
  'إطلاق البوابة الرسمية ونظام إدارة فريق حدباء ون (H.U ONE)',
  'Launch of the Official H.U ONE Portal & Management System',
  'منصة موحدة لتنظيم أعمال الفريق، متابعة الأنشطة، وتوثيق الحضور عبر رموز QR الآمنة.',
  'A unified platform for coordinating team operations, tracking activities, and recording attendance securely via QR codes.',
  'يسعدنا الإعلان عن إطلاق المنصة الرقمية الرسمية لفريق حدباء ون (H.U ONE). تضم المنصة الموقع التعريفي الرسمي إلى جانب نظام داخلي خاص للأعضاء لإدارة الجلسات، تسجيل الحضور السريع عبر رموز الاستجابة السريعة (QR)، ومتابعة الإعلانات والتقارير الدورية بدقة وشفافية.',
  'We are pleased to announce the launch of the official digital platform for H.U ONE. The platform brings together our official public website and a private internal workspace for managing attendance sessions, fast QR check-ins, announcements, and operational reports.',
  true,
  true,
  1,
  now()
where not exists (select 1 from public.announcements);

insert into public.activities (
  title,
  title_en,
  description,
  description_en,
  category,
  location,
  activity_date,
  status,
  is_featured,
  is_public,
  display_order
)
select * from (
  values
    (
      'الاجتماع التخطيطي الدوري للفريق',
      'Periodic Team Planning Meeting',
      'مراجعة خطة العمل الفصلية، توزيع المهام بين الأقسام، وتحديد الأولويات ومؤشرات الأداء للمرحلة القادمة.',
      'Reviewing the quarterly roadmap, aligning department responsibilities, and setting key milestones for the upcoming cycle.',
      'اجتماع',
      'قاعة الاجتماعات الرئيسية – الموصل',
      current_date + 7,
      'upcoming',
      true,
      true,
      1
    ),
    (
      'ورشة عمل: التنظيم وإدارة المشاريع الجماعية',
      'Workshop: Organization & Collaborative Project Management',
      'جلسة تطبيقية لتعزيز مهارات التخطيط والتنسيق الفعّال بين أعضاء الفريق وتوثيق مخرجات العمل.',
      'Hands-on session focused on strengthening team planning, coordination workflows, and deliverable documentation.',
      'ورشة عمل',
      'مركز التدريب – حدباء ون',
      current_date + 14,
      'upcoming',
      true,
      true,
      2
    ),
    (
      'ملتقى تقييم الأداء وتطوير المبادرات',
      'Performance Review & Initiatives Forum',
      'استعراض أبرز إنجازات الفرق الفرعية ومناقشة مقترحات التطوير والبرامج الجديدة للفترة المقبلة.',
      'Showcasing recent milestones across sub-teams and discussing improvement proposals for upcoming programs.',
      'فعالية',
      'الموصل',
      current_date - 10,
      'completed',
      true,
      true,
      3
    )
) as v(title, title_en, description, description_en, category, location, activity_date, status, is_featured, is_public, display_order)
where not exists (select 1 from public.activities);
