import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from .env.local first, then fall back to .env
dotenv.config({ path: '.env.local' });
dotenv.config();

const { Client } = pg;

const oldUrl = process.env.OLD_DATABASE_URL;
const newUrl = process.env.DATABASE_URL;

if (!newUrl) {
  console.error('Error: DATABASE_URL environment variable is missing.');
  process.exit(1);
}

async function runMigration() {
  console.log('Connecting to database...');

  const targetClient = new Client({
    connectionString: newUrl,
    ssl: newUrl.includes('localhost') || newUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  let sourceClient;
  if (oldUrl) {
    sourceClient = new Client({
      connectionString: oldUrl,
      ssl: oldUrl.includes('localhost') || oldUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
    });
  }

  try {
    if (sourceClient) {
      await sourceClient.connect();
      console.log('Connected to SOURCE database.');
    }

    await targetClient.connect();
    console.log('Connected to TARGET database.');

    // 1. Initialize Tables in the Target Database
    console.log('Initializing schema in target database...');
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS google_calendars (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        color VARCHAR(50) NOT NULL,
        active BOOLEAN NOT NULL DEFAULT TRUE
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        color VARCHAR(50) DEFAULT '#3b82f6',
        avatar VARCHAR(10),
        password TEXT DEFAULT '',
        is_default BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS google_oauth_tokens (
        id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
        refresh_token TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS research_projects (
        id VARCHAR(50) PRIMARY KEY,
        topic VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL,
        created_date VARCHAR(50) NOT NULL,
        last_active_date VARCHAR(50) NOT NULL,
        scoping_messages JSONB
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS research_chapters (
        project_id VARCHAR(50) REFERENCES research_projects(id) ON DELETE CASCADE,
        chapter_id VARCHAR(50) NOT NULL,
        index INTEGER NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        status VARCHAR(50) NOT NULL,
        outline JSONB,
        conversation JSONB,
        quiz JSONB,
        quiz_answers JSONB,
        quiz_grade JSONB,
        PRIMARY KEY (project_id, chapter_id)
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS spotify_history (
        played_at TIMESTAMP WITH TIME ZONE PRIMARY KEY,
        track_id VARCHAR(255) NOT NULL,
        title VARCHAR(255) NOT NULL,
        artists TEXT NOT NULL,
        album VARCHAR(255) NOT NULL,
        duration_ms INTEGER NOT NULL,
        spotify_url TEXT
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS location_history (
        timestamp TIMESTAMP WITH TIME ZONE PRIMARY KEY,
        latitude DOUBLE PRECISION NOT NULL,
        longitude DOUBLE PRECISION NOT NULL,
        address TEXT,
        name TEXT
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS fortnite_baseline (
        account_id VARCHAR(255) PRIMARY KEY,
        username VARCHAR(255),
        solo_kills INT NOT NULL DEFAULT 0,
        solo_matches INT NOT NULL DEFAULT 0,
        solo_wins INT NOT NULL DEFAULT 0,
        duo_kills INT NOT NULL DEFAULT 0,
        duo_matches INT NOT NULL DEFAULT 0,
        duo_wins INT NOT NULL DEFAULT 0,
        squad_kills INT NOT NULL DEFAULT 0,
        squad_matches INT NOT NULL DEFAULT 0,
        squad_wins INT NOT NULL DEFAULT 0,
        trio_kills INT NOT NULL DEFAULT 0,
        trio_matches INT NOT NULL DEFAULT 0,
        trio_wins INT NOT NULL DEFAULT 0,
        overall_kills INT NOT NULL DEFAULT 0,
        overall_matches INT NOT NULL DEFAULT 0,
        overall_wins INT NOT NULL DEFAULT 0,
        last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS match_history (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        game_mode VARCHAR(100) NOT NULL,
        kills INT NOT NULL,
        description TEXT NOT NULL,
        friends TEXT[]
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS todos (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        assigned_to VARCHAR(50),
        repeat_type VARCHAR(50) NOT NULL DEFAULT 'one-time',
        repeat_value INTEGER NOT NULL DEFAULT 1,
        completed_at TIMESTAMP WITH TIME ZONE,
        due_date DATE,
        due_time VARCHAR(5),
        depends_on_id INTEGER REFERENCES todos(id) ON DELETE SET NULL,
        last_completed_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        tags TEXT[] DEFAULT '{}'
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        endpoint TEXT PRIMARY KEY,
        keys_p256dh TEXT NOT NULL,
        keys_auth TEXT NOT NULL,
        user_id VARCHAR(100),
        settings JSONB DEFAULT '{"todo": {"due_time_enabled": false, "due_time_assignee": "all", "due_time_offset_minutes": 15, "digest_enabled": false, "digest_times": ["09:00", "18:00"], "digest_assignee": "all"}, "budget": {"enabled": false, "notify_new_transactions": true}}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS location_names (
        id SERIAL PRIMARY KEY,
        display_name TEXT,
        address TEXT,
        latitude DOUBLE PRECISION,
        longitude DOUBLE PRECISION,
        radius_meters INTEGER NOT NULL DEFAULT 150,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS fortnite_friends (
        username VARCHAR(255) PRIMARY KEY,
        nickname VARCHAR(255),
        avatar_url TEXT
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS journal_dictionary (
        word VARCHAR(255) PRIMARY KEY,
        definition TEXT NOT NULL DEFAULT '',
        entry_type VARCHAR(50) NOT NULL DEFAULT 'vocabulary',
        replacement TEXT NOT NULL DEFAULT ''
      );
    `);

    await targetClient.query(`
      ALTER TABLE journal_dictionary ADD COLUMN IF NOT EXISTS entry_type VARCHAR(50) NOT NULL DEFAULT 'vocabulary';
      ALTER TABLE journal_dictionary ADD COLUMN IF NOT EXISTS replacement TEXT NOT NULL DEFAULT '';
    `).catch(err => console.log('Note: ALTER TABLE journal_dictionary columns failed/skipped:', err.message));

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS trakt_history (
        history_id BIGINT PRIMARY KEY,
        watched_at TIMESTAMP WITH TIME ZONE NOT NULL,
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        show_title VARCHAR(255),
        season INTEGER,
        number INTEGER,
        year INTEGER,
        action VARCHAR(50),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS stremio_history (
        id SERIAL PRIMARY KEY,
        item_id VARCHAR(255) NOT NULL,
        video_id VARCHAR(255),
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        season INTEGER,
        episode INTEGER,
        last_watched TIMESTAMP WITH TIME ZONE NOT NULL,
        time_watched BIGINT DEFAULT 0,
        duration BIGINT DEFAULT 0,
        times_watched INTEGER DEFAULT 0,
        raw_state JSONB,
        first_watched TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT unique_stremio_watch_event UNIQUE (item_id, video_id, last_watched)
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS steam_history (
        id SERIAL PRIMARY KEY,
        game_id INTEGER NOT NULL,
        game_name VARCHAR(255) NOT NULL,
        session_start TIMESTAMP WITH TIME ZONE NOT NULL,
        last_seen TIMESTAMP WITH TIME ZONE NOT NULL,
        session_end TIMESTAMP WITH TIME ZONE,
        synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `).catch(err => console.log('Note: steam_history table/alter failed:', err.message));

    await targetClient.query(`
      ALTER TABLE stremio_history ADD COLUMN IF NOT EXISTS first_watched TIMESTAMP WITH TIME ZONE;
    `).catch(err => console.log('Note: ALTER TABLE stremio_history ADD COLUMN first_watched failed:', err.message));

    await targetClient.query(`
      UPDATE stremio_history SET first_watched = last_watched WHERE first_watched IS NULL;
    `).catch(err => console.log('Note: UPDATE stremio_history first_watched failed:', err.message));

    // Clean up unwatched auto-queued episodes (time_watched < 10000)
    await targetClient.query(`
      DELETE FROM stremio_history WHERE time_watched < 10000;
    `).catch(err => console.log('Note: stremio_history cleanup time_watched failed:', err.message));

    // Clean up duplicate entries for the same item_id, video_id, and day (keeping latest last_watched)
    await targetClient.query(`
      DELETE FROM stremio_history
      WHERE id NOT IN (
        SELECT id FROM (
          SELECT DISTINCT ON (item_id, COALESCE(video_id, ''), DATE(last_watched AT TIME ZONE 'UTC')) id
          FROM stremio_history
          ORDER BY item_id, COALESCE(video_id, ''), DATE(last_watched AT TIME ZONE 'UTC'), last_watched DESC
        ) sub
      );
    `).catch(err => console.log('Note: stremio_history duplicate cleanup failed:', err.message));



    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS shopping_categories (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL UNIQUE,
        icon VARCHAR(50) NOT NULL DEFAULT 'Tag',
        color VARCHAR(50) NOT NULL DEFAULT '#10B981',
        display_order INT DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await targetClient.query(`
      ALTER TABLE shopping_categories ADD COLUMN IF NOT EXISTS display_order INT DEFAULT 0;
    `).catch(err => {
      console.log('Note: ALTER TABLE shopping_categories ADD COLUMN display_order failed/skipped:', err.message);
    });

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS shopping_items (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        category VARCHAR(100) NOT NULL DEFAULT 'Other',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        checked BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        last_purchased_at TIMESTAMP WITH TIME ZONE
      );
    `);

    // Add constraint linking shopping_items(category) to shopping_categories(name)
    await targetClient.query(`
      ALTER TABLE shopping_items 
      ADD CONSTRAINT fk_item_category 
      FOREIGN KEY (category) 
      REFERENCES shopping_categories(name) 
      ON UPDATE CASCADE 
      ON DELETE SET DEFAULT;
    `).catch(err => {
      if (!err.message.includes('already exists') && !err.message.includes('multiple primary keys')) {
        console.log('Note: ADD CONSTRAINT fk_item_category skipped/failed:', err.message);
      }
    });

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS notes (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        note TEXT NOT NULL,
        latitude DOUBLE PRECISION,
        longitude DOUBLE PRECISION
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS chrome_history (
        id SERIAL PRIMARY KEY,
        url TEXT NOT NULL,
        title TEXT,
        visit_time TIMESTAMP WITH TIME ZONE NOT NULL,
        typed_count INTEGER DEFAULT 0,
        visit_count INTEGER DEFAULT 0,
        is_local BOOLEAN DEFAULT TRUE,
        UNIQUE (visit_time, url)
      );
    `);

    await targetClient.query(`
      ALTER TABLE chrome_history ADD COLUMN IF NOT EXISTS is_local BOOLEAN DEFAULT TRUE;
    `).catch(err => {
      console.log('Note: ALTER TABLE chrome_history ADD COLUMN is_local failed/skipped:', err.message);
    });

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS chrome_history_summaries (
        cluster_hash VARCHAR(64) PRIMARY KEY,
        summary TEXT NOT NULL,
        start_time TIMESTAMP WITH TIME ZONE,
        end_time TIMESTAMP WITH TIME ZONE,
        is_local BOOLEAN DEFAULT TRUE,
        page_count INTEGER DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS stremio_shuffler_playlists (
        id VARCHAR(255) PRIMARY KEY,
        playlists JSONB NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS budget_categories (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        color VARCHAR(50) DEFAULT '#3b82f6',
        icon_id INTEGER DEFAULT 0,
        budget NUMERIC DEFAULT 0,
        category_type VARCHAR(50) DEFAULT 'expense',
        target_goal_amount NUMERIC DEFAULT 0,
        target_goal_date VARCHAR(20)
      );
    `);

    await targetClient.query(`
      ALTER TABLE budget_categories ADD COLUMN IF NOT EXISTS category_type VARCHAR(50) DEFAULT 'expense';
      ALTER TABLE budget_categories ADD COLUMN IF NOT EXISTS target_goal_amount NUMERIC DEFAULT 0;
      ALTER TABLE budget_categories ADD COLUMN IF NOT EXISTS target_goal_date VARCHAR(20);
    `).catch(err => {
      console.log('Note: ALTER TABLE budget_categories ADD COLUMN goal columns failed/skipped:', err.message);
    });

    // Media Recommendations & Watchlist tables
    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_items (
        id SERIAL PRIMARY KEY,
        media_type VARCHAR(30) NOT NULL DEFAULT 'movie',
        external_id VARCHAR(100) NOT NULL,
        title TEXT NOT NULL,
        year VARCHAR(20),
        poster_url TEXT,
        genres JSONB DEFAULT '[]',
        director TEXT,
        description TEXT,
        imdb_rating VARCHAR(20),
        runtime VARCHAR(50),
        cached_aspects JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (media_type, external_id)
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_reviews (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        media_item_id INTEGER NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        rating INTEGER CHECK (rating >= 1 AND rating <= 10),
        loved_aspects JSONB DEFAULT '[]',
        disliked_aspects JSONB DEFAULT '[]',
        notes TEXT DEFAULT '',
        reviewed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (user_id, media_item_id)
      );
      CREATE INDEX IF NOT EXISTS idx_media_reviews_user ON media_reviews(user_id);
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_watchlist (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        media_item_id INTEGER NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        status VARCHAR(30) NOT NULL DEFAULT 'want_to_watch',
        source VARCHAR(30) NOT NULL DEFAULT 'manual',
        rec_reason TEXT,
        rec_source_title TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (user_id, media_item_id)
      );
      CREATE INDEX IF NOT EXISTS idx_media_watchlist_user_status ON media_watchlist(user_id, status);
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_rec_sessions (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        mode VARCHAR(30) NOT NULL DEFAULT 'single',
        source_media_item_id INTEGER REFERENCES media_items(id) ON DELETE SET NULL,
        source_title TEXT,
        modifiers JSONB DEFAULT '{}',
        recommendations JSONB NOT NULL DEFAULT '[]',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_media_rec_sessions_user ON media_rec_sessions(user_id, created_at DESC);
    `);

    // Media enhancements: cast list, loved/disliked people, comfort-watch toggle, manual favorite people
    await targetClient.query(`
      ALTER TABLE media_items ADD COLUMN IF NOT EXISTS cast_members JSONB DEFAULT '[]';
      ALTER TABLE media_items ADD COLUMN IF NOT EXISTS season_count INTEGER;
      ALTER TABLE media_items ADD COLUMN IF NOT EXISTS cached_mechanics JSONB DEFAULT '[]';
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS loved_people JSONB DEFAULT '[]';
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS disliked_people JSONB DEFAULT '[]';
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS loved_mechanics JSONB DEFAULT '[]';
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS disliked_mechanics JSONB DEFAULT '[]';
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS is_comfort_watch BOOLEAN DEFAULT FALSE;
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS watch_status VARCHAR(30);
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS seasons_watched INTEGER;
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS progress_note VARCHAR(100);
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS started_at DATE;
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS finished_at DATE;
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS hours_played NUMERIC(6,1);
      ALTER TABLE media_reviews ADD COLUMN IF NOT EXISTS category_ratings JSONB DEFAULT '[]';
      ALTER TABLE media_watchlist ADD COLUMN IF NOT EXISTS is_owned BOOLEAN DEFAULT FALSE;
      ALTER TABLE media_watchlist ADD COLUMN IF NOT EXISTS owned_platform VARCHAR(40) DEFAULT NULL;
      ALTER TABLE media_watchlist ADD COLUMN IF NOT EXISTS notes TEXT DEFAULT '';
    `).catch(err => {
      console.log('Note: ALTER TABLE media columns failed/skipped:', err.message);
    });

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS steam_owned_games (
        appid INTEGER PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        normalized_name VARCHAR(255) NOT NULL,
        owner_steam_id VARCHAR(40),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_steam_owned_games_norm_name ON steam_owned_games(normalized_name);
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS steam_wishlist_synced (
        appid INTEGER PRIMARY KEY,
        media_item_id INTEGER,
        title VARCHAR(255) NOT NULL DEFAULT '',
        synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_lists (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        name VARCHAR(120) NOT NULL,
        color VARCHAR(30) NOT NULL DEFAULT 'indigo',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_media_lists_user ON media_lists(user_id);

      CREATE TABLE IF NOT EXISTS media_list_items (
        id SERIAL PRIMARY KEY,
        list_id INTEGER NOT NULL REFERENCES media_lists(id) ON DELETE CASCADE,
        media_item_id INTEGER NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        added_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (list_id, media_item_id)
      );
      CREATE INDEX IF NOT EXISTS idx_media_list_items_list ON media_list_items(list_id);
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_play_logs (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        review_id INTEGER NOT NULL REFERENCES media_reviews(id) ON DELETE CASCADE,
        media_item_id INTEGER NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
        played_date DATE NOT NULL,
        duration_minutes INTEGER,
        progress_percent INTEGER,
        notes TEXT NOT NULL DEFAULT '',
        source VARCHAR(30) NOT NULL DEFAULT 'manual',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_media_play_logs_review_date ON media_play_logs(review_id, played_date ASC, id ASC);
      CREATE INDEX IF NOT EXISTS idx_media_play_logs_user_date ON media_play_logs(user_id, played_date DESC);
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_favorite_people (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        role VARCHAR(30) NOT NULL DEFAULT 'actor',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (user_id, name, role)
      );
      CREATE INDEX IF NOT EXISTS idx_media_favorite_people_user ON media_favorite_people(user_id);
    `);

    await targetClient.query(`
      CREATE TABLE IF NOT EXISTS media_tag_preferences (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        tag VARCHAR(255) NOT NULL,
        preference VARCHAR(30) NOT NULL DEFAULT 'boosted',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE (user_id, tag)
      );
      CREATE INDEX IF NOT EXISTS idx_media_tag_preferences_user ON media_tag_preferences(user_id);
    `);

    await targetClient.query(`
      ALTER TABLE todos ALTER COLUMN due_date DROP NOT NULL;
    `).catch(err => {
      console.log('Note: ALTER COLUMN due_date DROP NOT NULL failed/skipped:', err.message);
    });

    // Migrate todos: completed (boolean) to completed_at (timestamp)
    await targetClient.query(`
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE;
    `).catch(err => {
      console.log('Note: ALTER TABLE todos ADD COLUMN completed_at failed/skipped:', err.message);
    });

    await targetClient.query(`
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS due_time VARCHAR(5);
    `).catch(err => {
      console.log('Note: ALTER TABLE todos ADD COLUMN due_time failed/skipped:', err.message);
    });

    await targetClient.query(`
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS depends_on_id INTEGER REFERENCES todos(id) ON DELETE SET NULL;
    `).catch(err => {
      console.log('Note: ALTER TABLE todos ADD COLUMN depends_on_id failed/skipped:', err.message);
    });

    await targetClient.query(`
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS last_completed_at TIMESTAMP WITH TIME ZONE;
    `).catch(err => {
      console.log('Note: ALTER TABLE todos ADD COLUMN last_completed_at failed/skipped:', err.message);
    });

    await targetClient.query(`
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
    `).catch(err => {
      console.log('Note: ALTER TABLE todos ADD COLUMN tags failed/skipped:', err.message);
    });

    // Migrate assigned_to names to user_ids if legacy names exist
    await targetClient.query(`
      UPDATE todos SET assigned_to = users.id FROM users WHERE LOWER(todos.assigned_to) = LOWER(users.name) OR todos.assigned_to = 'me';
    `).catch(err => {
      console.log('Note: Migrating assigned_to names to user_ids failed/skipped:', err.message);
    });

    // Populate completed_at if it's null and completed is true
    const checkCompletedCol = await targetClient.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name='todos' AND column_name='completed';
    `);

    if (checkCompletedCol.rows.length > 0) {
      await targetClient.query(`
        UPDATE todos 
        SET completed_at = COALESCE(created_at, NOW()) 
        WHERE completed = TRUE AND completed_at IS NULL;
      `);
      await targetClient.query(`
        ALTER TABLE todos DROP COLUMN completed;
      `).catch(err => {
        console.log('Note: Dropping completed column failed:', err.message);
      });
    }

    // Migrate fortnite_baseline to add win tracking columns
    await targetClient.query(`
      ALTER TABLE fortnite_baseline ADD COLUMN IF NOT EXISTS solo_wins INT NOT NULL DEFAULT 0;
      ALTER TABLE fortnite_baseline ADD COLUMN IF NOT EXISTS duo_wins INT NOT NULL DEFAULT 0;
      ALTER TABLE fortnite_baseline ADD COLUMN IF NOT EXISTS squad_wins INT NOT NULL DEFAULT 0;
      ALTER TABLE fortnite_baseline ADD COLUMN IF NOT EXISTS trio_wins INT NOT NULL DEFAULT 0;
      ALTER TABLE fortnite_baseline ADD COLUMN IF NOT EXISTS overall_wins INT NOT NULL DEFAULT 0;
    `).catch(err => {
      console.log('Note: Adding wins columns to fortnite_baseline failed/skipped:', err.message);
    });

    // 1. Add account_id column if not exists
    await targetClient.query(`
      ALTER TABLE fortnite_baseline ADD COLUMN IF NOT EXISTS account_id VARCHAR(255);
    `);

    // 2. Backfill DarthWilbur's account_id if it's null
    await targetClient.query(`
      UPDATE fortnite_baseline SET account_id = '80189f4e7bf04ad3a781c21701ee2bf4' WHERE username = 'DarthWilbur' AND account_id IS NULL;
    `);

    // 3. Backfill any other rows that have null account_id (e.g. from tests or other users)
    await targetClient.query(`
      UPDATE fortnite_baseline SET account_id = username WHERE account_id IS NULL;
    `);

    // 4. Set account_id to NOT NULL
    await targetClient.query(`
      ALTER TABLE fortnite_baseline ALTER COLUMN account_id SET NOT NULL;
    `);

    // 5. Change primary key constraint to account_id if it is currently username
    try {
      const pkeyCheck = await targetClient.query(`
        SELECT a.attname
        FROM pg_index i
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE i.indrelid = 'fortnite_baseline'::regclass AND i.indisprimary;
      `);
      const primaryKeys = pkeyCheck.rows.map(r => r.attname);
      if (primaryKeys.includes('username')) {
        console.log('Migrating fortnite_baseline primary key from username to account_id...');
        await targetClient.query(`
          ALTER TABLE fortnite_baseline DROP CONSTRAINT IF EXISTS fortnite_baseline_pkey;
          ALTER TABLE fortnite_baseline ADD CONSTRAINT fortnite_baseline_pkey PRIMARY KEY (account_id);
        `);
      }
    } catch (pkeyErr) {
      console.log('Note: Changing primary key of fortnite_baseline failed/skipped:', pkeyErr.message);
    }

    // 6. Add friends column to match_history table
    await targetClient.query(`
      ALTER TABLE match_history ADD COLUMN IF NOT EXISTS friends TEXT[];
    `).catch(err => {
      console.log('Note: Adding friends column to match_history failed/skipped:', err.message);
    });

    // 7. Add nickname and avatar_url columns to fortnite_friends table
    await targetClient.query(`
      ALTER TABLE fortnite_friends ADD COLUMN IF NOT EXISTS nickname VARCHAR(255);
      ALTER TABLE fortnite_friends ADD COLUMN IF NOT EXISTS avatar_url TEXT;
    `).catch(err => {
      console.log('Note: Adding columns to fortnite_friends failed/skipped:', err.message);
    });

    // 8. Add notification settings columns to push_subscriptions table
    await targetClient.query(`
      ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS user_id VARCHAR(100);
      ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{"todo": {"due_time_enabled": false, "due_time_assignee": "all", "due_time_offset_minutes": 15, "digest_enabled": false, "digest_times": ["09:00", "18:00"], "digest_assignee": "all"}, "budget": {"enabled": false, "notify_new_transactions": true}}'::jsonb;
      CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON push_subscriptions(user_id);
    `).catch(err => {
      console.log('Note: Altering push_subscriptions columns failed/skipped:', err.message);
    });

    await targetClient.query(`
      ALTER TABLE budget_transactions ADD COLUMN IF NOT EXISTS original_description TEXT;
      UPDATE budget_transactions SET original_description = name WHERE original_description IS NULL;
      ALTER TABLE budget_transactions ADD COLUMN IF NOT EXISTS account_id TEXT;
      ALTER TABLE budget_transactions ADD COLUMN IF NOT EXISTS split_parent_id TEXT;
      ALTER TABLE budget_transactions ADD COLUMN IF NOT EXISTS cost_basis NUMERIC;
      ALTER TABLE budget_transactions ADD COLUMN IF NOT EXISTS net_gain NUMERIC;
      UPDATE budget_transactions 
      SET type = 'income', 
          category = 'Investment Income',
          net_gain = COALESCE(net_gain, amount)
      WHERE (type = 'investment_trade' OR category = 'INVESTMENTS')
        AND (note ILIKE '%subtype: sell%' OR name ILIKE '%sell%' OR name ILIKE '%sold%' OR note ILIKE '%subtype: dividend%' OR name ILIKE '%dividend%')
        AND amount > 0;
      ALTER TABLE budget_plaid_connections ADD COLUMN IF NOT EXISTS account_names JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE budget_plaid_connections ADD COLUMN IF NOT EXISTS account_colors JSONB DEFAULT '{}'::jsonb;
      ALTER TABLE budget_transactions DROP COLUMN IF EXISTS account;
      ALTER TABLE budget_transactions DROP COLUMN IF EXISTS account_mask;
    `).catch(err => {
      console.log('Note: Altering budget tables columns failed/skipped:', err.message);
    });

    console.log('Schema initialization complete.');


    if (sourceClient) {
      // Start target transaction
      await targetClient.query('BEGIN');

      // 2. Migrate google_calendars
      console.log('Fetching google_calendars from source...');
      const calendarsResult = await sourceClient.query('SELECT * FROM google_calendars');
      console.log(`Found ${calendarsResult.rows.length} calendar records to migrate.`);

      for (const row of calendarsResult.rows) {
        await targetClient.query(`
          INSERT INTO google_calendars (id, name, color, active)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            color = EXCLUDED.color,
            active = EXCLUDED.active
        `, [row.id, row.name, row.color, row.active]);
      }
      console.log('google_calendars migrated.');

      // 3. Migrate research_projects
      console.log('Fetching research_projects from source...');
      const projectsResult = await sourceClient.query('SELECT * FROM research_projects');
      console.log(`Found ${projectsResult.rows.length} research projects to migrate.`);

      for (const row of projectsResult.rows) {
        await targetClient.query(`
          INSERT INTO research_projects (id, topic, status, created_date, last_active_date, scoping_messages)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (id) DO UPDATE SET
            topic = EXCLUDED.topic,
            status = EXCLUDED.status,
            created_date = EXCLUDED.created_date,
            last_active_date = EXCLUDED.last_active_date,
            scoping_messages = EXCLUDED.scoping_messages
        `, [row.id, row.topic, row.status, row.created_date, row.last_active_date, JSON.stringify(row.scoping_messages)]);
      }
      console.log('research_projects migrated.');

      // 4. Migrate research_chapters
      console.log('Fetching research_chapters from source...');
      const chaptersResult = await sourceClient.query('SELECT * FROM research_chapters');
      console.log(`Found ${chaptersResult.rows.length} research chapters to migrate.`);

      for (const row of chaptersResult.rows) {
        await targetClient.query(`
          INSERT INTO research_chapters (
            project_id, chapter_id, index, title, description, status,
            outline, conversation, quiz, quiz_answers, quiz_grade
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
          ON CONFLICT (project_id, chapter_id) DO UPDATE SET
            index = EXCLUDED.index,
            title = EXCLUDED.title,
            description = EXCLUDED.description,
            status = EXCLUDED.status,
            outline = EXCLUDED.outline,
            conversation = EXCLUDED.conversation,
            quiz = EXCLUDED.quiz,
            quiz_answers = EXCLUDED.quiz_answers,
            quiz_grade = EXCLUDED.quiz_grade
        `, [
          row.project_id,
          row.chapter_id,
          row.index,
          row.title,
          row.description,
          row.status,
          JSON.stringify(row.outline),
          JSON.stringify(row.conversation),
          JSON.stringify(row.quiz),
          JSON.stringify(row.quiz_answers),
          JSON.stringify(row.quiz_grade)
        ]);
      }
      console.log('research_chapters migrated.');

      // Commit target transaction
      await targetClient.query('COMMIT');
      console.log('Migration successfully completed and committed!');
    } else {
      console.log('No SOURCE database configured; skipping data migration.');
    }

  } catch (error) {
    console.error('Migration failed:', error);
    try {
      await targetClient.query('ROLLBACK');
      console.log('Rolled back target database transaction.');
    } catch (rollbackError) {
      console.error('Error rolling back transaction:', rollbackError);
    }
  } finally {
    if (sourceClient) {
      try {
        await sourceClient.end();
      } catch (err) { }
    }
    await targetClient.end();
    console.log('Disconnected from databases.');
  }
}

runMigration();
