-- Lowers the largest reel from 20 MB to 10 MB. Run once, after limits.sql.
-- Reels already uploaded stay as they are.
update storage.buckets set file_size_limit = 10485760 where id = 'clips';
