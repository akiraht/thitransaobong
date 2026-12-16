-- ============================================================================
-- SUPABASE POSTGRES SCHEMA — THỊ TRẤN SAO BÔNG (PRODUCTION / BETA DEPLOY 1)
-- Tương thích: Giai đoạn 1 → 6.5b (Profiles, Ví Sao, Skin, Huy hiệu,
-- Trang trí nhà 6 slot, Kinh tế Mini-Game, Lời chúc, Truyện tranh, Custom Quests)
--
-- Cách chạy:
-- 1. Mở Supabase Dashboard (khuyên dùng Region Singapore) → SQL Editor → New query.
-- 2. Dán toàn bộ nội dung file này và bấm Run.
-- 3. File viết theo chuẩn idempotent (chạy lại nhiều lần vẫn an toàn).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. BẢNG HỒ SƠ CƯ DÂN (profiles)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE,
  nickname TEXT NOT NULL DEFAULT 'Bạn nhỏ đáng yêu',
  avatar_choice TEXT NOT NULL DEFAULT 'user_character',
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),

  -- Kinh tế & Tiến độ tổng
  star_balance INTEGER NOT NULL DEFAULT 100 CHECK (star_balance >= 0),
  town_hearts INTEGER NOT NULL DEFAULT 0 CHECK (town_hearts >= 0),
  daily_streak INTEGER NOT NULL DEFAULT 0 CHECK (daily_streak >= 0),
  total_quests_completed INTEGER NOT NULL DEFAULT 0 CHECK (total_quests_completed >= 0),
  last_streak_date DATE,

  -- Sưu tầm, Skin, Huy hiệu & Khám phá (Giai đoạn 6.1+)
  unlocked_skins JSONB NOT NULL DEFAULT '[]'::jsonb,
  earned_badges JSONB NOT NULL DEFAULT '[]'::jsonb,
  explored_actions JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Trang trí Ngôi Nhà 6 vị trí ngoại thất (Giai đoạn 6.4)
  house_decor JSONB NOT NULL DEFAULT '{
    "ownedIds": [],
    "equipped": {
      "roof_deco": null,
      "fence_lights": null,
      "door_wreath": null,
      "garden_left": null,
      "garden_right": null,
      "pet_companion": null
    }
  }'::jsonb,

  -- Mini-Game mở khóa & Kỷ lục (Giai đoạn 6.3–6.5b)
  unlocked_minigames JSONB NOT NULL DEFAULT '[]'::jsonb,
  minigame_stats JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Kỷ niệm & Cộng đồng
  saved_stars JSONB NOT NULL DEFAULT '[]'::jsonb,
  collected_comics JSONB NOT NULL DEFAULT '[]'::jsonb,
  mood_calendar JSONB NOT NULL DEFAULT '[]'::jsonb,
  liked_wish_ids JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Quản trị & Chống spam (chỉ Admin được sửa)
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  block_reason TEXT NOT NULL DEFAULT '',
  blocked_at TIMESTAMPTZ,
  last_device_id TEXT,
  last_ip TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Bổ sung cột nếu nâng cấp từ schema Giai đoạn 5 cũ
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS star_balance INTEGER NOT NULL DEFAULT 100;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS unlocked_skins JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS earned_badges JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS explored_actions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS house_decor JSONB NOT NULL DEFAULT '{"ownedIds":[],"equipped":{"roof_deco":null,"fence_lights":null,"door_wreath":null,"garden_left":null,"garden_right":null,"pet_companion":null}}'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS unlocked_minigames JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS minigame_stats JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS liked_wish_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS block_reason TEXT NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_device_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_ip TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DROP INDEX IF EXISTS public.idx_profiles_username_lower;
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower
  ON public.profiles (LOWER(username))
  WHERE username IS NOT NULL;

-- ============================================================================
-- 2. BẢNG LỜI CHÚC CỘNG ĐỒNG TRÊN BẦU TRỜI SAO (wishes)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.wishes (
  id TEXT PRIMARY KEY,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  nickname TEXT NOT NULL DEFAULT 'Người lạ',
  author_title TEXT NOT NULL DEFAULT '🕊️ Sứ Giả Bầu Trời',
  stamp TEXT NOT NULL DEFAULT 'star',
  mood TEXT NOT NULL DEFAULT 'all',
  message TEXT NOT NULL CHECK (char_length(message) <= 220),
  likes INTEGER NOT NULL DEFAULT 0 CHECK (likes >= 0),
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wishes_approved_created ON public.wishes (approved, created_at DESC);

-- ============================================================================
-- 3. BẢNG TIẾN ĐỘ THEO NGÀY (daily_progress) — Quests + Lượt chơi Mini-Game
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.daily_progress (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  date_key DATE NOT NULL,
  completed_quest_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  inworld_quests JSONB NOT NULL DEFAULT '{}'::jsonb,
  minigame_plays JSONB NOT NULL DEFAULT '{}'::jsonb,
  reward_claimed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, date_key)
);

ALTER TABLE public.daily_progress ADD COLUMN IF NOT EXISTS minigame_plays JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ============================================================================
-- 4. BẢNG KHO TRUYỆN TRANH MỖI NGÀY & TRUYỆN ẢNH ADMIN (comics)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.comics (
  id TEXT PRIMARY KEY,
  publish_date DATE,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'archived')),
  min_level INTEGER NOT NULL DEFAULT 0,
  pin_as_today BOOLEAN NOT NULL DEFAULT FALSE,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT 'Ban Biên Tập Thị Trấn',
  moral TEXT NOT NULL DEFAULT '',
  pages_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  views_count INTEGER NOT NULL DEFAULT 0,
  collect_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.comics ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_comics_status_publish ON public.comics (status, publish_date DESC);

-- ============================================================================
-- 5. BẢNG NHIỆM VỤ TÙY CHỈNH TỪ ADMIN (custom_quests)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.custom_quests (
  id TEXT PRIMARY KEY,
  quest_type TEXT NOT NULL DEFAULT 'visit' CHECK (quest_type IN ('quiz', 'collect', 'visit')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  title TEXT NOT NULL,
  npc_id TEXT NOT NULL DEFAULT 'star',
  npc_name TEXT NOT NULL DEFAULT 'Thị Trấn Sao Bông',
  icon TEXT NOT NULL DEFAULT '🎯',
  map_id TEXT NOT NULL DEFAULT 'map_hope_hill',
  map_name TEXT NOT NULL DEFAULT 'Đỉnh Đồi Hy Vọng',
  action_type TEXT NOT NULL,
  reward_stars INTEGER NOT NULL DEFAULT 20,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.custom_quests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ============================================================================
-- 6. BẢNG CHẶN IP / THIẾT BỊ SPAM (blocked_entries — chỉ Admin quản lý)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.blocked_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type TEXT NOT NULL CHECK (target_type IN ('ip', 'device')),
  target_value TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Vi phạm quy định cộng đồng',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (target_type, target_value)
);

-- ============================================================================
-- 7. HÀM HỖ TRỢ BẢO MẬT & TRIGGER TỰ ĐỘNG
-- ============================================================================

-- Kiểm tra user hiện tại có phải Admin hay không (tránh đệ quy RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_blocked = FALSE
  );
$$;

-- Tự động cập nhật cột updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Chặn user thường tự nâng quyền lên admin hoặc tự mở khóa is_blocked
CREATE OR REPLACE FUNCTION public.guard_profile_admin_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Cho phép SQL Editor / Service Role (auth.uid() IS NULL) hoặc Admin chỉnh sửa mọi trường
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.role := 'user';
    NEW.is_blocked := FALSE;
    NEW.block_reason := '';
    NEW.blocked_at := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.role := OLD.role;
    NEW.is_blocked := OLD.is_blocked;
    NEW.block_reason := OLD.block_reason;
    NEW.blocked_at := OLD.blocked_at;
  END IF;

  RETURN NEW;
END;
$$;

-- Tự động tạo dòng profiles khi user đăng ký qua Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, nickname)
  VALUES (
    NEW.id,
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'username', '')), ''),
    COALESCE(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'nickname', '')), ''), 'Bạn nhỏ đáng yêu')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- RPC an toàn để thả tim lời chúc (không cần cấp quyền UPDATE trực tiếp bảng wishes)
CREATE OR REPLACE FUNCTION public.increment_wish_like(p_wish_id TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_likes INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Cần đăng nhập để thả tim lời chúc';
  END IF;

  UPDATE public.wishes
  SET likes = likes + 1
  WHERE id = p_wish_id AND approved = TRUE
  RETURNING likes INTO v_likes;

  RETURN COALESCE(v_likes, 0);
END;
$$;

-- RPC an toàn kiểm tra thiết bị / IP hiện tại có bị chặn không (không lộ danh sách blocklist)
CREATE OR REPLACE FUNCTION public.check_client_blocked(p_device_id TEXT DEFAULT NULL, p_ip TEXT DEFAULT NULL)
RETURNS TABLE(is_blocked BOOLEAN, reason TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT TRUE, b.reason
  FROM public.blocked_entries b
  WHERE (p_device_id IS NOT NULL AND b.target_type = 'device' AND b.target_value = p_device_id)
     OR (p_ip IS NOT NULL AND b.target_type = 'ip' AND b.target_value = p_ip)
  LIMIT 1;
$$;

-- Gắn Triggers
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_guard_admin_fields ON public.profiles;
CREATE TRIGGER trg_profiles_guard_admin_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_admin_fields();

DROP TRIGGER IF EXISTS trg_daily_progress_updated_at ON public.daily_progress;
CREATE TRIGGER trg_daily_progress_updated_at
  BEFORE UPDATE ON public.daily_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_comics_updated_at ON public.comics;
CREATE TRIGGER trg_comics_updated_at
  BEFORE UPDATE ON public.comics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_custom_quests_updated_at ON public.custom_quests;
CREATE TRIGGER trg_custom_quests_updated_at
  BEFORE UPDATE ON public.custom_quests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ============================================================================
-- 8. BẬT ROW LEVEL SECURITY (RLS) & POLICIES CHẶT CHẼ
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_quests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_entries ENABLE ROW LEVEL SECURITY;

-- --- PROFILES ---
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users upsert own profile" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_admin" ON public.profiles;

CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id AND role = 'user' AND is_blocked = FALSE);

CREATE POLICY "profiles_update_own_or_admin"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

CREATE POLICY "profiles_delete_admin"
  ON public.profiles FOR DELETE
  USING (public.is_admin());

-- --- WISHES ---
DROP POLICY IF EXISTS "Anyone reads approved wishes" ON public.wishes;
DROP POLICY IF EXISTS "Authenticated inserts wish" ON public.wishes;
DROP POLICY IF EXISTS "wishes_select_approved_own_or_admin" ON public.wishes;
DROP POLICY IF EXISTS "wishes_insert_authenticated_pending" ON public.wishes;
DROP POLICY IF EXISTS "wishes_update_admin" ON public.wishes;
DROP POLICY IF EXISTS "wishes_delete_admin" ON public.wishes;

CREATE POLICY "wishes_select_approved_own_or_admin"
  ON public.wishes FOR SELECT
  USING (approved = TRUE OR auth.uid() = author_id OR public.is_admin());

CREATE POLICY "wishes_insert_authenticated_pending"
  ON public.wishes FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND author_id = auth.uid()
    AND approved = FALSE
  );

CREATE POLICY "wishes_update_admin"
  ON public.wishes FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "wishes_delete_admin"
  ON public.wishes FOR DELETE
  USING (public.is_admin());

-- --- DAILY PROGRESS ---
DROP POLICY IF EXISTS "Users manage own daily progress" ON public.daily_progress;
DROP POLICY IF EXISTS "daily_progress_own_or_admin" ON public.daily_progress;

CREATE POLICY "daily_progress_own_or_admin"
  ON public.daily_progress FOR ALL
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- --- COMICS ---
DROP POLICY IF EXISTS "Anyone reads approved comics" ON public.comics;
DROP POLICY IF EXISTS "comics_select_approved_or_admin" ON public.comics;
DROP POLICY IF EXISTS "comics_insert_pending_or_admin" ON public.comics;
DROP POLICY IF EXISTS "comics_update_admin" ON public.comics;
DROP POLICY IF EXISTS "comics_delete_admin" ON public.comics;

CREATE POLICY "comics_select_approved_or_admin"
  ON public.comics FOR SELECT
  USING (status = 'approved' OR public.is_admin());

CREATE POLICY "comics_insert_pending_or_admin"
  ON public.comics FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND status = 'pending')
  );

CREATE POLICY "comics_update_admin"
  ON public.comics FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "comics_delete_admin"
  ON public.comics FOR DELETE
  USING (public.is_admin());

-- --- CUSTOM QUESTS ---
DROP POLICY IF EXISTS "Anyone reads enabled quests" ON public.custom_quests;
DROP POLICY IF EXISTS "custom_quests_select_enabled_or_admin" ON public.custom_quests;
DROP POLICY IF EXISTS "custom_quests_write_admin" ON public.custom_quests;

CREATE POLICY "custom_quests_select_enabled_or_admin"
  ON public.custom_quests FOR SELECT
  USING (enabled = TRUE OR public.is_admin());

CREATE POLICY "custom_quests_write_admin"
  ON public.custom_quests FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- --- BLOCKED ENTRIES ---
DROP POLICY IF EXISTS "blocked_entries_admin_only" ON public.blocked_entries;

CREATE POLICY "blocked_entries_admin_only"
  ON public.blocked_entries FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 9. STORAGE BUCKET CHO ẢNH TRUYỆN TRANH (comics)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('comics', 'comics', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "comics_storage_public_read" ON storage.objects;
DROP POLICY IF EXISTS "comics_storage_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "comics_storage_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "comics_storage_admin_delete" ON storage.objects;

CREATE POLICY "comics_storage_public_read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'comics');

CREATE POLICY "comics_storage_admin_insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'comics' AND public.is_admin());

CREATE POLICY "comics_storage_admin_update"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'comics' AND public.is_admin())
  WITH CHECK (bucket_id = 'comics' AND public.is_admin());

CREATE POLICY "comics_storage_admin_delete"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'comics' AND public.is_admin());

-- ============================================================================
-- GHI CHÚ CẤP QUYỀN ADMIN LẦN ĐẦU (chạy riêng sau khi tạo tài khoản Admin trong Auth):
-- UPDATE public.profiles SET role = 'admin' WHERE id = '<UUID_TAI_KHOAN_ADMIN>';
-- ============================================================================
