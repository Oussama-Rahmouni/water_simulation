import styles from "./navigation.module.css"

export default function Navigation() {
  return (
    <nav className={styles.nav}>
      <div className={styles.logo}>
        <p>Soft Horizon</p>
      </div>

      <div className={styles.navItems}>
        <p>Product</p>
        <p>Concept</p>
        <p>Partners</p>
        <button>Try now</button>
      </div>
    </nav>
  )
}

