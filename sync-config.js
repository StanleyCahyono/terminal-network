// Shared actions across devices. Leave SYNC as null to share between the tabs of one browser
// only. To share between every device, create the shared-actions table in a Supabase project and fill in its
// project URL and its public "anon" key (safe to publish: row-level security limits it to reading and adding actions).
export const SYNC = null;
// export const SYNC = { url: 'https://YOUR-PROJECT.supabase.co', key: 'YOUR-ANON-KEY', table: 'actions', poll: 5000 };
