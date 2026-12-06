---
name: frontend-design
description: Frontend Design — ออกแบบ UI/UX ที่สวยงามและไม่ดูเหมือน AI generic เหมาะสำหรับสร้าง component, layout, และ design system
---

# Frontend Design - ออกแบบ UI ที่ไม่ดู Generic

เมื่อผู้ใช้เรียกใช้ skill นี้ (พูดว่า "/design", "ui design", "make it pretty") ให้ออกแบบหน้าตาที่ดูเป็นมืออาชีพ ไม่ดูเหมือน AI output ทั่วไป

## ปัญหาที่แก้

**ปัญหา**: AI ออกแบบ UI มักดู generic เหมือนกันหมด →:
- Bootstrap default look
- Colors ไม่มี personality
- Spacing/typography ไม่สวย
- Layout ธรรมดาๆ ไม่มีมิติ

**วิธีแก้ Frontend Design**: ใช้หลักการออกแบบจริง → เน้นความเป็นเอกลักษณ์

## ขั้นตอนที่ 1: เข้าใจ Brand & Context

### 🔍 คำถามก่อนออกแบบ
1. **Type ของ app?**
   - SaaS dashboard? → Professional, data-focused
   - Consumer app? → Playful, engaging
   - Dev tool? → Clean, minimal
   - E-commerce? → Trust-building, conversion-focused

2. **Brand personality?**
   - Modern & Bold → Dark mode, gradients, sharp edges
   - Friendly & Soft → Pastels, rounded corners, warm colors
   - Premium & Lux → Gold/black, serif fonts, generous spacing
   - Tech & Futuristic → Neon, glassmorphism, monospace accents

3. **Target users?**
   - Developers → Terminal-like, monospace, dark themes
   - General public → Simple, large touch targets
   - Business users → Dense data, tables, professional
   - Creative users → Visual, vibrant, experimental

## ขั้นตอนที่ 2: Design System Foundation

### 🎨 Color Palette (ไม่ใช่ default!)

**❌ Generic**:
```css
--primary: #007bff;  /* Bootstrap blue */
--secondary: #6c757d;
--success: #28a745;
```

**✅ Personality-driven**:
```css
/* Modern SaaS - Deep Ocean */
:root {
  --primary: #2563eb;      /* Rich blue */
  --primary-light: #3b82f6;
  --primary-dark: #1e40af;
  --accent: #06b6d4;       /* Cyan accent */
  --bg: #0f172a;            /* Deep dark */
  --surface: #1e293b;
  --text: #f8fafc;
  --text-muted: #94a3b8;
}

/* Consumer App - Sunset */
:root {
  --primary: #f43f5e;       /* Rose */
  --secondary: #fb923c;    /* Orange */
  --accent: #a855f7;        /* Purple accent */
  --bg: #fdf4ff;            /* Very light pink */
  --surface: #ffffff;
  --text: #1f2937;
}

/* Dev Tool - Terminal */
:root {
  --primary: #10b981;       /* Emerald green */
  --dim: #064e3b;
  --bg: #0d1117;            /* GitHub dark */
  --surface: #161b22;
  --text: #c9d1d9;
  --code: #79c0ff;
}
```

### ✏️ Typography (มี personality)

**❌ Generic**:
```css
font-family: -apple-system, sans-serif;
font-size: 16px;
```

**✅ Personality-driven**:
```css
/* Modern SaaS */
:root {
  --font-sans: 'Inter', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', monospace;
  --font-display: 'Cal Sans', sans-serif;

  --text-xs: 0.75rem;   /* 12px */
  --text-sm: 0.875rem;  /* 14px */
  --text-base: 1rem;    /* 16px */
  --text-lg: 1.125rem;  /* 18px */
  --text-xl: 1.25rem;   /* 20px */
  --text-2xl: 1.5rem;   /* 24px */
}

/* Consumer App - Friendly */
:root {
  --font-sans: 'Nunito', system-ui, sans-serif;
  --font-display: 'Fredoka One', cursive;

  --text-base: 1.125rem;  /* Slightly larger */
}

/* Dev Tool - Code-like */
:root {
  --font-sans: 'IBM Plex Sans', sans-serif;
  --font-mono: 'Fira Code', monospace;  /* Ligatures! */

  --text-base: 0.9375rem;  /* Slightly smaller, dense */
}
```

### 📐 Spacing & Scale (ไม่ใช่ random!)

**❌ Generic**:
```css
padding: 10px;
margin: 20px;
gap: 15px;
```

**✅ Consistent scale**:
```css
:root {
  --space-1: 0.25rem;  /* 4px */
  --space-2: 0.5rem;   /* 8px */
  --space-3: 0.75rem;  /* 12px */
  --space-4: 1rem;     /* 16px */
  --space-6: 1.5rem;   /* 24px */
  --space-8: 2rem;     /* 32px */
  --space-12: 3rem;    /* 48px */
}

/* Use them! */
.card { padding: var(--space-6); }
.button { padding: var(--space-3) var(--space-4); }
```

### 🔲 Border Radius (match personality)

```css
/* Sharp/Modern */
:root { --radius: 4px; }

/* Balanced */
:root { --radius: 8px; }

/* Soft/Friendly */
:root { --radius: 12px; }

/* Very Rounded */
:root { --radius: 9999px; }  /* Pills, tags */
```

## ขั้นตอนที่ 3: Component Design Patterns

### 🎯 Common Components (ไม่ generic!)

#### Button (มี personality!)

**❌ Generic**:
```tsx
<button className="btn btn-primary">Click</button>
```

**✅ Personality-driven**:
```tsx
/* Modern SaaS - Subtle gradient */
<button className="
  bg-gradient-to-br from-blue-500 to-blue-700
  hover:from-blue-600 hover:to-blue-800
  text-white font-semibold
  px-6 py-3 rounded-lg
  shadow-lg shadow-blue-500/25
  transform transition hover:-translate-y-0.5
">
  Action
</button>

/* Consumer - Bouncy */
<button className="
  bg-rose-500 hover:bg-rose-600
  text-white font-bold
  px-8 py-4 rounded-2xl
  shadow-lg shadow-rose-500/30
  transform transition active:scale-95
">
  Let's Go!
</button>

/* Dev Tool - Minimal */
<button className="
  bg-emerald-500/10 hover:bg-emerald-500/20
  text-emerald-400
  px-4 py-2 rounded
  border border-emerald-500/30
  font-mono text-sm
">
  > Run
</button>
```

#### Card (มี depth!)

**❌ Generic**:
```tsx
<div className="card">Content</div>
```

**✅ Personality-driven**:
```tsx
/* Modern SaaS - Glass */
<div className="
  backdrop-blur-xl bg-white/10
  border border-white/20
  rounded-2xl p-6
  shadow-xl
">
  Content
</div>

/* Consumer - Soft shadow */
<div className="
  bg-white rounded-3xl p-6
  shadow-xl shadow-rose-500/10
  border-4 border-rose-100
">
  Content
</div>

/* Dev Tool - Terminal */
<div className="
  bg-[#161b22] rounded-lg p-4
  border border-gray-800
  font-mono text-sm
">
  <span className="text-emerald-400">$</span> Content
</div>
```

#### Input (มี focus state!)

```tsx
/* Modern SaaS - Glow focus */
<input className="
  w-full px-4 py-3 rounded-lg
  bg-slate-800/50 border border-slate-700
  text-white placeholder-slate-400
  focus:outline-none focus:ring-2 focus:ring-blue-500
  focus:border-transparent transition
"/>

/* Consumer - Soft focus */
<input className="
  w-full px-4 py-3 rounded-2xl
  bg-rose-50 border-2 border-rose-200
  text-gray-800 placeholder-rose-300
  focus:outline-none focus:border-rose-400 focus:bg-white
  transition
"/>
```

## ขั้นตอนที่ 4: Layout Principles

### 📱 Responsive (ไม่ hardcode!)

**❌ Bad**:
```tsx
<div style={{ width: '300px', height: '200px' }}>
```

**✅ Good**:
```tsx
<div className="w-full max-w-md aspect-video">
```

### 🎨 Visual Hierarchy (ขนาดอย่างเดียว!)

**❌ Same size**:
```tsx
<h1 className="text-xl">Title</h1>
<p className="text-xl">Content</p>
```

**✅ Clear hierarchy**:
```tsx
<h1 className="text-4xl font-bold">Title</h1>
<p className="text-base text-gray-600">Content</p>
```

### 🎯 White Space (ใจกว้าง!)

**❌ Cramped**:
```tsx
<div className="p-2">Content</div>
```

**✅ Generous**:
```tsx
<div className="p-8 md:p-12">Content</div>
```

## ขั้นตอนที่ 5: Animation & Micro-interactions

### ✨ Subtle animations (เดี๋ยวเท่านั้น!)

```css
/* Fade in */
@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Hover lift */
.hover-lift {
  transition: transform 200ms ease, box-shadow 200ms ease;
}
.hover-lift:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 20px rgba(0,0,0,0.1);
}

/* Focus ring */
.focus-ring:focus-within {
  ring: 2px solid var(--primary);
  ring-offset: 2px;
}
```

## ตัวอย่าง Complete Component

### 🎯 Data Card (Modern SaaS)

```tsx
function MetricCard({ label, value, change }) {
  return (
    <div className="
      bg-gradient-to-br from-slate-800 to-slate-900
      rounded-2xl p-6
      border border-slate-700
      shadow-xl
      hover:border-slate-600 transition-colors
    ">
      <div className="flex items-center justify-between mb-4">
        <span className="text-slate-400 text-sm font-medium">
          {label}
        </span>
        <span className={`
          text-sm font-semibold
          ${change >= 0 ? 'text-emerald-400' : 'text-rose-400'}
        `}>
          {change >= 0 ? '+' : ''}{change}%
        </span>
      </div>
      <div className="text-3xl font-bold text-white">
        {value}
      </div>
      <div className="mt-4 h-1 bg-slate-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-500 rounded-full"
          style={{ width: `${Math.abs(change)}%` }}
        />
      </div>
    </div>
  );
}
```

### 🎯 User Profile (Consumer App)

```tsx
function ProfileCard({ user }) {
  return (
    <div className="
      bg-white rounded-3xl p-8
      shadow-xl shadow-rose-500/10
      border-4 border-rose-100
      max-w-sm mx-auto
    ">
      <div className="relative -mt-16 mb-4">
        <div className="
          w-24 h-24 rounded-full
          bg-gradient-to-br from-rose-400 to-pink-500
          flex items-center justify-center
          text-white text-3xl font-bold
          shadow-lg shadow-rose-500/30
        ">
          {user.name[0]}
        </div>
        <div className="
          absolute bottom-0 right-0
          w-6 h-6 bg-emerald-500 rounded-full
          border-4 border-white
        "/>
      </div>
      <h3 className="text-2xl font-bold text-gray-800">
        {user.name}
      </h3>
      <p className="text-rose-500 font-medium mt-1">
        {user.role}
      </p>
      <div className="mt-6 flex gap-3">
        <button className="
          flex-1 bg-rose-500 hover:bg-rose-600
          text-white font-bold py-3 rounded-2xl
          transition active:scale-95
        ">
          Follow
        </button>
        <button className="
          flex-1 bg-rose-100 hover:bg-rose-200
          text-rose-600 font-bold py-3 rounded-2xl
          transition active:scale-95
        ">
          Message
        </button>
      </div>
    </div>
  );
}
```

## กฎสำคัญ

1. **ไม่ใช้ default Bootstrap/Tailwind colors** — สร้าง palette เอง
2. **Consistent spacing scale** — ไม่ random
3. **Personality ตรงกับ type ของ app** — dev tool ≠ consumer app
4. **Generous white space** — ดู premium กว่า
5. **Subtle animations** — เดี๋ยวเท่านั้น ไม่สะใจ
6. **Focus states** — accessibility + polish

## Output Format

เมื่อออกแบบ component ให้แสดง:

```
## 🎨 Design: [Component Name]

### Style Profile
- Type: [Modern SaaS / Consumer / Dev Tool]
- Personality: [description]

### Design Tokens
```css
:root {
  /* Colors */
  --primary: #2563eb;
  --accent: #06b6d4;
  ...
  /* Typography */
  --font-sans: 'Inter', ...;
  ...
}
```

### Component Code
[tsx/css code]

### Usage Notes
- [เคล็ดลับการใช้]
- [สิ่งที่ควรหลีกเลี่ยง]
```
