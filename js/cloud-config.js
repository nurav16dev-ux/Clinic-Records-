/* Clinic Records - Cloud (Supabase) connection.
   The publishable key is meant to be in the app: what each login can see is decided by the
   access rules inside the database (cloud/supabase-setup.sql), not by this key.
   NEVER put the secret key or the service_role key here.
   To go back to saving only on this computer, make both values empty: url: "", key: "" */
window.CLOUD_CONFIG = {
  url: "https://bljncnjcbpjgetecgyok.supabase.co",
  key: "sb_publishable_3lSAdRNf9nL_mnVUCQgE7Q_7S_7D5OE",
};
