import { useEffect, useState } from 'react';
import { Shell, StandingCard } from '../components/Shell.jsx';
import { courseStats } from '../lib/db.js';
import { DEMO } from '../lib/demo.js';
import { useAuth, useDbTick } from '../state.jsx';

export function Lookup({ matric }) {
  const { auth } = useAuth();
  const tick = useDbTick();
  const [value, setValue] = useState(matric || '');
  const [record, setRecord] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    setValue(matric || '');
    if (!matric) {
      setRecord(null);
      setMissing(false);
      return undefined;
    }
    let live = true;
    courseStats(matric).then((result) => {
      if (!live) return;
      setRecord(result);
      setMissing(!result);
    });
    return () => {
      live = false;
    };
  }, [matric, tick]);

  function onSubmit(event) {
    event.preventDefault();
    const next = value.replace(/\s+/g, '');
    window.location.hash = `#/lookup?matric=${encodeURIComponent(next)}`;
  }

  const back = auth?.role === 'student' ? '#/student' : auth?.role === 'lecturer' ? '#/lecturer' : '#/';

  return (
    <Shell title="70% eligibility" back={back} wide>
      <form className="card form" onSubmit={onSubmit}>
        <label htmlFor="lookup-matric">Matric number</label>
        <input
          id="lookup-matric"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="230591001"
        />
        <button type="submit" className="primary">Look up</button>
        <p className="fine">
          Try {DEMO.lookupMatrics.map((item, index) => (
            <span key={item}>
              {index ? ', ' : ''}<a href={`#/lookup?matric=${item}`}>{item}</a>
            </span>
          ))}.
        </p>
      </form>
      {missing ? <p className="banner danger" role="alert">That matric number is not on this device.</p> : null}
      {record ? (
        <section className="stack">
          <h2 className="section-title">{record.student.name}</h2>
          <p className="fine">Safe is 70% or above. At Risk is 50–69%. Ineligible is under 50%.</p>
          {record.stats.map((stat) => <StandingCard key={stat.code} stat={stat} />)}
        </section>
      ) : null}
    </Shell>
  );
}
