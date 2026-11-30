(function () {
  const config = window.ROSTER_CONFIG || {};
  const configured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
  let client = null;

  async function getClient() {
    if (!configured) return null;
    if (client) return client;
    const module = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    client = module.createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" }
    });
    return client;
  }
  async function rpc(name, body = {}) {
    const supabase = await getClient();
    if (!supabase) return null;
    const { data, error } = await supabase.rpc(name, body);
    if (error) throw error;
    return data;
  }

  window.RosterBackend = {
    configured,
    async session() { return configured ? { user: { id: "open-team-form" } } : null; },
    async profile() { return { role: "employee", employee_code: null, full_name: "Open team form" }; },
    async signInWithGoogle() {
      throw new Error("Google sign-in is disabled for this roster.");
    },
    async signOut() {},
    async loadState() { return rpc("open_get_roster_state"); },
    async requestIdentity(employeeCode, fullName) { return rpc("request_identity_mapping", { p_employee_code: employeeCode, p_full_name: fullName }); },
    async mappingRequests() { return rpc("get_mapping_requests"); },
    async decideIdentity(requestId, approved) { return rpc("decide_identity_mapping", { p_request_id: requestId, p_approved: approved }); },
    async verifyEmployee(employeeCode, accessCode) { return rpc("open_verify_employee_access", { p_employee_code: employeeCode, p_access_code: accessCode }); },
    async verifyAdmin(adminName, accessCode) { return rpc("open_verify_admin_access", { p_admin_name: adminName, p_access_code: accessCode }); },
    async saveAvailability(employeeCode, accessCode, month, dates) { return rpc("open_save_availability", { p_employee_code: employeeCode, p_access_code: accessCode, p_month: month, p_na_dates: dates }); },
    async saveRoster(month, roster, accessCode) { return rpc("open_save_roster", { p_month: month, p_roster: roster, p_actor_name: roster.generatedBy || "Roster admin", p_access_code: accessCode }); },
    async finalizeRoster(month, actorName = "Roster admin", accessCode) { return rpc("open_finalize_roster", { p_month: month, p_actor_name: actorName, p_access_code: accessCode }); },
    async requestSwap(request, accessCode) { return rpc("open_create_swap_request", { p_request: request, p_access_code: accessCode }); },
    async decideColleagueSwap(requestId, approved, colleagueCode, accessCode) { return rpc("open_decide_colleague_swap_request", { p_request_id: requestId, p_colleague_code: colleagueCode, p_access_code: accessCode, p_approved: approved }); },
    async revokeSwap(requestId, requesterCode, accessCode) { return rpc("open_revoke_swap_request", { p_request_id: requestId, p_requester_code: requesterCode, p_access_code: accessCode }); },
    async decideSwap(requestId, approved) { return rpc("decide_swap_request", { p_request_id: requestId, p_approved: approved }); },
    async loadSpecialVolunteers(eventKey) { return rpc("open_get_special_weekend_volunteers", { p_event_key: eventKey }); },
    async saveSpecialVolunteer(eventKey, employeeCode, accessCode, dates) { return rpc("open_save_special_weekend_volunteer", { p_event_key: eventKey, p_employee_code: employeeCode, p_access_code: accessCode, p_dates: dates }); },
  };
})();
