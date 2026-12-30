use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
    sync::Mutex,
};
use uuid::Uuid;

pub type Res<T> = Result<T, String>;
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

pub struct Store(Mutex<Connection>);

impl Store {
    pub fn open(path: &Path) -> Res<Self> {
        let db = Connection::open(path).map_err(err)?;
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
   CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY, doc TEXT NOT NULL, saved INTEGER DEFAULT (unixepoch()));
   CREATE TABLE IF NOT EXISTS original_desktop(id INTEGER PRIMARY KEY CHECK (id=1), revision INTEGER NOT NULL, doc TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS grants(id TEXT PRIMARY KEY, file TEXT UNIQUE NOT NULL);
   CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY, ext TEXT NOT NULL, image BLOB NOT NULL);").map_err(err)?;
        let store = Self(Mutex::new(db));
        // Old wallpaper blobs and path grants are safe to reclaim only after
        // the previous run's in-memory undo stack has gone away.
        if let Err(reason) = store.reclaim() {
            eprintln!("DeskScene cache cleanup skipped: {reason}");
        }
        Ok(store)
    }
    fn lock(&self) -> Res<std::sync::MutexGuard<'_, Connection>> {
        self.0.lock().map_err(err)
    }
    fn reclaim(&self) -> Res<()> {
        fn references(value: &Value, set: &mut HashSet<String>) {
            match value {
                Value::String(s) if s.len() == 36 && Uuid::try_parse(s).is_ok() => {
                    set.insert(s.clone());
                }
                Value::Array(values) => {
                    for item in values {
                        references(item, set)
                    }
                }
                Value::Object(values) => {
                    for item in values.values() {
                        references(item, set)
                    }
                }
                _ => {}
            }
        }
        let mut db = self.lock()?;
        let tx = db.transaction().map_err(err)?;
        let mut kept = HashSet::new();
        {
            let mut q = tx.prepare("SELECT doc FROM workspace").map_err(err)?;
            let rows = q.query_map([], |r| r.get::<_, String>(0)).map_err(err)?;
            for row in rows {
                let doc: Value = serde_json::from_str(&row.map_err(err)?).map_err(err)?;
                if doc["version"] != 1 {
                    return Ok(());
                }
                references(&doc, &mut kept);
            }
        }
        for name in ["assets", "grants"] {
            let mut ids = tx.prepare(&format!("SELECT id FROM {name}")).map_err(err)?;
            let unused = ids
                .query_map([], |r| r.get::<_, String>(0))
                .map_err(err)?
                .collect::<Result<Vec<_>, _>>()
                .map_err(err)?;
            let mut delete = tx
                .prepare(&format!("DELETE FROM {name} WHERE id=?1"))
                .map_err(err)?;
            for key in unused {
                if !kept.contains(&key) {
                    delete.execute([key]).map_err(err)?;
                }
            }
        }
        tx.commit().map_err(err)
    }
    pub fn save(&self, doc: &str) -> Res<()> {
        if doc.len() > 16 * 1024 * 1024 {
            return Err("工作区超过 16 MB，请精简图标包或场景。".into());
        }
        let v: Value = serde_json::from_str(doc).map_err(err)?;
        if v["version"] != 1 || !v["scenes"].as_array().is_some_and(|s| !s.is_empty()) {
            return Err("工作区无效，未覆盖旧数据。".into());
        }
        let mut db = self.lock()?;
        let tx = db.transaction().map_err(err)?;
        tx.execute("INSERT INTO workspace(doc) SELECT ?1 WHERE NOT EXISTS (SELECT 1 FROM workspace WHERE id=(SELECT MAX(id) FROM workspace) AND doc=?1)", [doc])
            .map_err(err)?;
        tx.execute(
            "DELETE FROM workspace WHERE id <= (SELECT MAX(id) - 12 FROM workspace)",
            [],
        )
        .map_err(err)?;
        tx.commit().map_err(err)
    }
    // GUI event loops may exit the process without dropping managed state.
    // Merge the WAL while we still own the connection on an orderly quit.
    pub fn checkpoint(&self) -> Res<()> {
        let busy: i32 = self
            .lock()?
            .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |r| r.get(0))
            .map_err(err)?;
        if busy != 0 {
            return Err("另一个连接正在使用本地数据库。".into());
        }
        Ok(())
    }
    pub fn load(&self, offset: usize) -> Res<Option<String>> {
        self.lock()?
            .query_row(
                "SELECT doc FROM workspace ORDER BY id DESC LIMIT 1 OFFSET ?1",
                [offset],
                |r| r.get(0),
            )
            .optional()
            .map_err(err)
    }
    pub fn revision(&self, id: usize) -> Res<Option<String>> {
        self.lock()?
            .query_row("SELECT doc FROM workspace WHERE id=?1", [id], |r| r.get(0))
            .optional()
            .map_err(err)
    }
    pub fn history(&self) -> Res<Vec<(i64, i64, i64)>> {
        let db = self.lock()?;
        let mut stmt = db
            .prepare("SELECT id, saved, length(CAST(doc AS BLOB)) FROM workspace ORDER BY id DESC")
            .map_err(err)?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .map_err(err)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(err)
    }
    // A first-run desktop survives history pruning, switching scenes and importing a workspace.
    pub fn original(&self) -> Res<Option<(i64, String)>> {
        self.lock()?
            .query_row(
                "SELECT revision, doc FROM original_desktop WHERE id=1",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(err)
    }
    pub fn save_original(&self, doc: &str, revision: usize) -> Res<i64> {
        if doc.len() > 16 * 1024 * 1024 {
            return Err("原始桌面备份过大，已取消排列。".into());
        }
        let v: Value = serde_json::from_str(doc).map_err(err)?;
        if v["version"] != 1
            || !v["firstAt"].is_u64()
            || !v["auto"].is_boolean()
            || !["icons", "windows"].iter().all(|&k| {
                v.get(k).is_some_and(|part| {
                    part.is_null()
                        || (part["items"].is_array()
                            && part["pending"].is_array()
                            && part["at"].is_u64())
                })
            })
        {
            return Err("桌面备份无效，未覆盖原有记录。".into());
        }
        let db = self.lock()?;
        // Compare-and-swap. A stale or partially loaded editor must never replace an existing snapshot.
        let n = if revision == 0 {
            db.execute(
                "INSERT OR IGNORE INTO original_desktop(id,revision,doc) VALUES(1,1,?1)",
                [doc],
            )
        } else {
            db.execute(
                "UPDATE original_desktop SET revision=revision+1,doc=?1 WHERE id=1 AND revision=?2",
                params![doc, revision],
            )
        }
        .map_err(err)?;
        if n != 1 {
            return Err("原始桌面备份已更新，请重启 DeskScene 后重试。".into());
        }
        Ok((revision as i64) + 1)
    }
    pub fn grant(&self, p: &Path) -> Res<String> {
        if !p.is_absolute() || !p.exists() {
            return Err("无法访问所选项目".into());
        }
        let path = p.to_str().ok_or("当前文件名不支持 UTF-8")?;
        let id = Uuid::new_v4().to_string();
        let db = self.lock()?;
        db.execute(
            "INSERT OR IGNORE INTO grants(id,file) VALUES(?1, ?2)",
            params![id, path],
        )
        .map_err(err)?;
        db.query_row("SELECT id FROM grants WHERE file=?1", [path], |r| r.get(0))
            .map_err(err)
    }
    pub fn resolve(&self, id: &str) -> Res<PathBuf> {
        let name: String = self
            .lock()?
            .query_row("SELECT file FROM grants WHERE id=?1", [id], |r| r.get(0))
            .map_err(|_| "引用已失效，请重新选择文件或文件夹。".to_string())?;
        Ok(PathBuf::from(name))
    }
    pub fn put_image(&self, ext: &str, bytes: &[u8]) -> Res<String> {
        let id = Uuid::new_v4().to_string();
        self.lock()?
            .execute(
                "INSERT INTO assets(id,ext,image) VALUES(?1,?2,?3)",
                params![id, ext, bytes],
            )
            .map_err(err)?;
        Ok(id)
    }
    pub fn image(&self, id: &str) -> Res<(String, Vec<u8>)> {
        self.lock()?
            .query_row("SELECT ext, image FROM assets WHERE id=?1", [id], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .map_err(err)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn original_survives_pruning_and_reopen() {
        let dir = std::env::temp_dir().join(Uuid::new_v4().simple().to_string());
        std::fs::create_dir(&dir).unwrap();
        let path = dir.join("qa.sqlite");
        let original=serde_json::json!({"version":1,"firstAt":1,"icons":{"at":1,"items":[],"pending":[]},"windows":null,"auto":false}).to_string();
        {
            let store = Store::open(&path).unwrap();
            assert_eq!(store.original().unwrap(), None);
            assert_eq!(store.save_original(&original, 0).unwrap(), 1);
            for i in 1..=20 {
                store
                    .save(&serde_json::json!({"version":1,"scenes":[i]}).to_string())
                    .unwrap()
            }
            assert!(store.save_original("{}", 1).is_err());
            assert!(store.save_original(&original, 0).is_err());
            assert_eq!(store.history().unwrap().len(), 12);
        }
        {
            let store = Store::open(&path).unwrap();
            assert_eq!(store.original().unwrap(), Some((1, original.clone())));
            let update = original.replace("false", "true");
            assert_eq!(store.save_original(&update, 1).unwrap(), 2);
            assert!(store.save_original(&original, 1).is_err());
            assert_eq!(store.original().unwrap(), Some((2, update)));
        }
        std::fs::remove_file(path).unwrap();
        std::fs::remove_dir(dir).unwrap();
    }
    #[test]
    fn saved_history_is_atomic_and_bounded() {
        let store = Store::open(Path::new(":memory:")).unwrap();
        assert_eq!(store.load(0).unwrap(), None);
        for k in 0..16 {
            store
                .save(&serde_json::json!({"version":1,"scenes":[k]}).to_string())
                .unwrap()
        }
        assert!(store.save("{}").is_err());
        let history = store.history().unwrap();
        assert_eq!(history.len(), 12);
        assert_eq!(store.revision(1).unwrap(), None);
        assert_eq!(
            store.revision(history[9].0 as usize).unwrap(),
            store.load(9).unwrap()
        );
        assert!(store.load(0).unwrap().unwrap().contains("[15]"));
        assert!(store.load(11).unwrap().unwrap().contains("[4]"));
    }
    #[test]
    fn reclaim_respects_retained_history_and_never_touches_originals() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        let dir = std::env::current_dir().unwrap();
        let id = db.grant(&dir).unwrap();
        let asset = db.put_image("png", &[1, 2, 3]).unwrap();
        let unused = db.put_image("png", &[4, 5]).unwrap();
        let payload =
            serde_json::json!({"version":1,"scenes":[{"pins":[id],"theme":{"image":asset}}]})
                .to_string();
        db.save(&payload).unwrap();
        db.save(&payload).unwrap();
        assert_eq!(db.history().unwrap().len(), 1);
        db.save(r#"{"version":1,"scenes":[{}]}"#).unwrap();
        db.reclaim().unwrap();
        assert_eq!(db.resolve(&id).unwrap(), dir);
        assert!(db.image(&asset).is_ok());
        assert!(db.image(&unused).is_err());
        for n in 0..13 {
            db.save(&serde_json::json!({"version":1,"scenes":[{"name":n}]}).to_string())
                .unwrap();
        }
        db.reclaim().unwrap();
        assert!(db.resolve(&id).is_err());
        assert!(dir.is_dir());
        assert!(db.image(&asset).is_err());
    }
    #[test]
    fn orderly_exit_commits_the_latest_revision_to_the_database_file() {
        let dir = std::env::temp_dir().join(format!("ds-test-{}", Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let file = dir.join("local.db");
        let store = Store::open(&file).unwrap();
        let expected = r#"{"version":1,"scenes":[{"name":"星夜"}]}"#;
        store.save(expected).unwrap();
        store.checkpoint().unwrap();
        let copy = dir.join("copy.db");
        std::fs::copy(&file, &copy).unwrap();
        let restored = Store::open(&copy).unwrap();
        assert_eq!(restored.load(0).unwrap().as_deref(), Some(expected));
        drop(restored);
        drop(store);
        std::fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn grants_are_stable() {
        let db = Store::open(Path::new(":memory:")).unwrap();
        let dir = std::env::current_dir().unwrap();
        let a = db.grant(&dir).unwrap();
        assert_eq!(db.grant(&dir).unwrap(), a);
        assert_eq!(db.resolve(&a).unwrap(), dir);
        assert!(db.resolve("../../some-file").is_err());
    }
}
