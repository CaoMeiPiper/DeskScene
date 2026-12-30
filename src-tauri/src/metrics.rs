use crate::store::{err, Res};
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Instant;
use sysinfo::{Networks, System};

pub struct Metrics {
    sample: Mutex<Option<Sample>>,
}
struct Sample {
    sys: System,
    net: Networks,
    time: Instant,
    last: Value,
}
impl Metrics {
    pub fn new() -> Self {
        Self {
            sample: Mutex::new(None),
        }
    }
    pub fn read(&self) -> Res<Value> {
        let mut data = self.sample.lock().map_err(err)?;
        let first = data.is_none();
        let s = data.get_or_insert_with(|| Sample {
            sys: System::new(),
            net: Networks::new_with_refreshed_list(),
            time: Instant::now(),
            last: Value::Null,
        });
        let age = s.time.elapsed().as_secs_f64();
        if !first && age < 1.0 {
            return Ok(s.last.clone());
        }
        s.sys.refresh_cpu_usage();
        s.sys.refresh_memory();
        s.net.refresh(true);
        let up = s
            .net
            .iter()
            .filter(|(n, _)| !n.starts_with("lo"))
            .map(|(_, d)| d.transmitted())
            .sum::<u64>();
        let down = s
            .net
            .iter()
            .filter(|(n, _)| !n.starts_with("lo"))
            .map(|(_, d)| d.received())
            .sum::<u64>();
        let total = s.sys.total_memory();
        let used = s.sys.used_memory();
        let per = |v: u64| if first { 0 } else { (v as f64 / age) as u64 };
        s.last = json!({"cpu":s.sys.global_cpu_usage().round() as u32,"memory":used.saturating_mul(100)/total.max(1),"used":used,"total":total,"up":per(up),"down":per(down)});
        s.time = Instant::now();
        Ok(s.last.clone())
    }
}
