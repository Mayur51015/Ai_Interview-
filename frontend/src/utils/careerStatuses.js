export const APPLICATION_STATUS_META = [
  { value: 'saved', label: 'Saved', variant: 'neutral' },
  { value: 'preparing', label: 'Preparing', variant: 'info' },
  { value: 'applied', label: 'Applied', variant: 'primary' },
  { value: 'assessment_scheduled', label: 'Assessment Scheduled', variant: 'warning' },
  { value: 'assessment_completed', label: 'Assessment Completed', variant: 'info' },
  { value: 'interview_scheduled', label: 'Interview Scheduled', variant: 'warning' },
  { value: 'interview_completed', label: 'Interview Completed', variant: 'info' },
  { value: 'offer_received', label: 'Offer Received', variant: 'success' },
  { value: 'rejected', label: 'Rejected', variant: 'error' },
  { value: 'withdrawn', label: 'Withdrawn', variant: 'neutral' },
];

export const APPLICATION_STATUS_MAP = Object.fromEntries(
  APPLICATION_STATUS_META.map((item) => [item.value, item])
);

export const EMPLOYMENT_TYPE_OPTIONS = [
  { value: 'full_time', label: 'Full-Time' },
  { value: 'part_time', label: 'Part-Time' },
  { value: 'internship', label: 'Internship' },
  { value: 'contract', label: 'Contract' },
  { value: 'freelance', label: 'Freelance' },
  { value: 'remote', label: 'Remote' },
  { value: 'other', label: 'Other' },
];

export const DEBRIEF_ROUND_TYPES = [
  { value: 'technical', label: 'Technical Interview' },
  { value: 'coding', label: 'Coding Interview' },
  { value: 'system_design', label: 'System Design Interview' },
  { value: 'hr', label: 'HR Interview' },
  { value: 'managerial', label: 'Managerial Interview' },
  { value: 'behavioral', label: 'Behavioural Interview' },
  { value: 'group_discussion', label: 'Group Discussion' },
  { value: 'final', label: 'Final Interview' },
  { value: 'other', label: 'Other' },
];

export const DEBRIEF_INTERVIEW_TYPES = [
  { value: 'video', label: 'Video Call' },
  { value: 'phone_screen', label: 'Phone Screen' },
  { value: 'in_person', label: 'In-Person' },
  { value: 'take_home', label: 'Take-Home / Coding' },
  { value: 'panel', label: 'Panel Interview' },
  { value: 'other', label: 'Other' },
];

export const DEBRIEF_MODES = [
  { value: 'online', label: 'Online / Remote' },
  { value: 'in_person', label: 'On-Site / In-Person' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'async', label: 'Asynchronous' },
];

export const DEBRIEF_OUTCOMES = [
  { value: 'pending', label: 'Pending' },
  { value: 'next_round', label: 'Advanced to Next Round' },
  { value: 'passed', label: 'Cleared Round' },
  { value: 'offer', label: 'Offer Received' },
  { value: 'rejected', label: 'Not Selected' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'unknown', label: 'Prefer Not to Specify' },
];
