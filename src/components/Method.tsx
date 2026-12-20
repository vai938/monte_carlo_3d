export const PAPER = {
  authors: 'Verma, M., Thapliyal, V., Mishra, A., & Rani, S.',
  year: 2024,
  title: 'Efficacy of 3D Monte Carlo Simulations vis-à-vis 2D in the Estimation of Pi: A Multifaceted Approach',
  journal: 'International Journal of Applied and Computational Mathematics',
  volume: 10,
  issue: 2,
  article: 87,
  doi: '10.1007/s40819-024-01708-6',
} as const;

export const PAPER_URL = `https://doi.org/${PAPER.doi}`;

function V({ children }: { children: string }) {
  return <var>{children}</var>;
}

export function Method() {
  return (
    <section className="method" aria-labelledby="method-heading">
      <h2 id="method-heading">How the estimate works</h2>

      <div className="method-body">
        <p className="method-lede">
          Draw <V>n</V> points uniformly at random in a region of known volume, count the <V>k</V> that land inside a
          body whose volume involves π, and solve for π. The standard error falls as 1/√<V>n</V>, so each extra correct
          decimal place costs about a hundred times more samples.
        </p>

        <div className="method-entry">
          <h3>Sphere in cube</h3>
          <p>
            The unit sphere has volume 4π/3 and the cube [−1, 1]³ has volume 8, so a uniform point lands inside the
            sphere with probability π/6. The estimate is 6<V>k</V>/<V>n</V>, with standard deviation
            6√(<V>p</V>(1 − <V>p</V>)/<V>n</V>) ≈ 3.00/√<V>n</V>. This is the estimator the original version of this
            site implemented.
          </p>
        </div>

        <div className="method-entry">
          <h3>2D dartboard</h3>
          <p>
            The unit disc covers π/4 of the square [−1, 1]², giving the estimate 4<V>k</V>/<V>n</V> with standard deviation
            ≈ 1.64/√<V>n</V>. Every 3D sample here is paired with a 2D sample from an independent random stream, so
            both curves in figures 2 and 3 share the same <V>n</V>. Per sample, the dartboard has the smaller variance;
            the dotted lines in figure 3 show the gap.
          </p>
        </div>

        <div className="method-entry">
          <h3>Polyhedra inscribed in a sphere</h3>
          <p>
            Two further estimators reverse the roles. A regular octahedron or icosahedron is inscribed in the unit
            sphere, and points are drawn uniformly inside the sphere by rejection from the cube, so no π-dependent
            transform is involved. The hit probability is <V>V</V>/(4π/3), giving the estimate <V>n</V>/<V>k</V> for the
            octahedron (<V>V</V> = 4/3) and 1.90211 <V>n</V>/<V>k</V> for the icosahedron (<V>V</V> ≈ 2.53615).
            Their standard deviations are about 4.60/√<V>n</V> and 2.54/√<V>n</V>; the error shown is a delta-method
            approximation, and both are ratio estimators with a small bias at low <V>n</V>. These two are extensions in
            this tool rather than results from the paper.
          </p>
        </div>

        <div className="method-entry">
          <h3>Reproducibility and export</h3>
          <p>
            Random numbers come from sfc32 seeded through splitmix32. A given seed and estimator reproduce the same run
            at any speed. The CSV export has one row per checkpoint: every sample up to 100, then 90 evenly spaced rows
            per decade, with counts, estimates, absolute and standard errors for both the 3D and 2D runs.
          </p>
        </div>
      </div>

      <aside className="reference" aria-labelledby="reference-heading">
        <h3 id="reference-heading">Paper</h3>
        <p className="reference-text">
          {PAPER.authors} ({PAPER.year}). <cite>{PAPER.title}</cite>. <i>{PAPER.journal}</i>, {PAPER.volume}(
          {PAPER.issue}), {PAPER.article}.
        </p>
        <p className="reference-summary">
          The paper compares Monte Carlo estimates of π from a 3D sampling geometry with the classic 2D method, using
          repeated runs at increasing sample sizes.
        </p>
        <a className="reference-link" href={PAPER_URL} rel="noopener">
          doi.org/{PAPER.doi}
        </a>
      </aside>
    </section>
  );
}
