INSERT OR IGNORE INTO templates (id, name, cut, mesh_storage_key, normal_map_key, uv_zones, is_active) VALUES
  (
    '00000000-0000-4000-8000-000000000101',
    'Classic Set-In',
    'set-in',
    'procedural://set-in',
    'procedural://fabric-mesh-normal',
    '{"chest_left":{"x":0.27,"y":0.24,"width":0.085,"height":0.085,"label":"Brust links"},"chest_center":{"x":0.14,"y":0.36,"width":0.22,"height":0.12,"label":"Brust Mitte"},"chest_right":{"x":0.145,"y":0.24,"width":0.085,"height":0.085,"label":"Brust rechts"},"sleeve_left":{"x":0.11,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel links"},"sleeve_right":{"x":0.61,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel rechts"},"neck_back":{"x":0.7,"y":0.14,"width":0.1,"height":0.06,"label":"Nacken"},"back_lower":{"x":0.64,"y":0.55,"width":0.22,"height":0.1,"label":"Rücken unten"}}',
    1
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    'Pro Raglan',
    'raglan',
    'procedural://raglan',
    'procedural://fabric-mesh-normal',
    '{"chest_left":{"x":0.27,"y":0.24,"width":0.085,"height":0.085,"label":"Brust links"},"chest_center":{"x":0.14,"y":0.36,"width":0.22,"height":0.12,"label":"Brust Mitte"},"chest_right":{"x":0.145,"y":0.24,"width":0.085,"height":0.085,"label":"Brust rechts"},"sleeve_left":{"x":0.11,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel links"},"sleeve_right":{"x":0.61,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel rechts"},"neck_back":{"x":0.7,"y":0.14,"width":0.1,"height":0.06,"label":"Nacken"},"back_lower":{"x":0.64,"y":0.55,"width":0.22,"height":0.1,"label":"Rücken unten"}}',
    1
  ),
  (
    '00000000-0000-4000-8000-000000000103',
    'Heritage Polo',
    'polo',
    'procedural://polo',
    'procedural://fabric-pique-normal',
    '{"chest_left":{"x":0.27,"y":0.24,"width":0.085,"height":0.085,"label":"Brust links"},"chest_center":{"x":0.14,"y":0.36,"width":0.22,"height":0.12,"label":"Brust Mitte"},"chest_right":{"x":0.145,"y":0.24,"width":0.085,"height":0.085,"label":"Brust rechts"},"sleeve_left":{"x":0.11,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel links"},"sleeve_right":{"x":0.61,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel rechts"},"neck_back":{"x":0.7,"y":0.14,"width":0.1,"height":0.06,"label":"Nacken"},"back_lower":{"x":0.64,"y":0.55,"width":0.22,"height":0.1,"label":"Rücken unten"}}',
    1
  ),
  (
    '00000000-0000-4000-8000-000000000104',
    'Aero V-Neck',
    'v-neck',
    'procedural://v-neck',
    'procedural://fabric-mesh-normal',
    '{"chest_left":{"x":0.27,"y":0.24,"width":0.085,"height":0.085,"label":"Brust links"},"chest_center":{"x":0.14,"y":0.36,"width":0.22,"height":0.12,"label":"Brust Mitte"},"chest_right":{"x":0.145,"y":0.24,"width":0.085,"height":0.085,"label":"Brust rechts"},"sleeve_left":{"x":0.11,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel links"},"sleeve_right":{"x":0.61,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel rechts"},"neck_back":{"x":0.7,"y":0.14,"width":0.1,"height":0.06,"label":"Nacken"},"back_lower":{"x":0.64,"y":0.55,"width":0.22,"height":0.1,"label":"Rücken unten"}}',
    1
  ),
  (
    '00000000-0000-4000-8000-000000000105',
    'Winter Long-Sleeve',
    'long-sleeve',
    'procedural://long-sleeve',
    'procedural://fabric-mesh-normal',
    '{"chest_left":{"x":0.27,"y":0.24,"width":0.085,"height":0.085,"label":"Brust links"},"chest_center":{"x":0.14,"y":0.36,"width":0.22,"height":0.12,"label":"Brust Mitte"},"chest_right":{"x":0.145,"y":0.24,"width":0.085,"height":0.085,"label":"Brust rechts"},"sleeve_left":{"x":0.11,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel links"},"sleeve_right":{"x":0.61,"y":0.77,"width":0.1,"height":0.1,"label":"Ärmel rechts"},"neck_back":{"x":0.7,"y":0.14,"width":0.1,"height":0.06,"label":"Nacken"},"back_lower":{"x":0.64,"y":0.55,"width":0.22,"height":0.1,"label":"Rücken unten"}}',
    1
  );

INSERT OR IGNORE INTO users (id, username, email, password_hash, role) VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    'admin',
    'admin@trikot-bee.local',
    'pbkdf2_sha256$100000$9a7a83c3b621ae59f105b2b988ea5445$bf9249bbfe7fd826a47bb981d5884d9a597ce7e88f26c7b0d97fd72d351de598',
    'ADMIN'
  );

INSERT OR IGNORE INTO contests (
  id,
  created_by,
  title,
  description,
  required_template_id,
  submission_start,
  voting_start,
  voting_end,
  max_votes_per_user,
  allow_self_vote
) VALUES
  (
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000000001',
    'Saison-Trikot 2026/27 — Heimtrikot',
    'Entwirf das minimalistische Heimtrikot für die kommende Saison. Klare Linien, hoher Wiedererkennungswert und maximale Spielfeld-Präsenz.',
    NULL,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days'),
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+12 days'),
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+20 days'),
    3,
    0
  ),
  (
    '00000000-0000-4000-8000-000000000202',
    '00000000-0000-4000-8000-000000000001',
    'Sonderedition BEE — Auswärtstrikot',
    'Reduzierte Farbwelt mit subtilen geometrischen Akzenten. Eine Einreichung pro Designer.',
    NULL,
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+5 days'),
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+19 days'),
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+28 days'),
    3,
    0
  );
