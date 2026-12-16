
import { Button } from '@/components/ui/button'

function App() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-slate-950">
      <h1 className="text-4xl font-bold text-white">
        Welcome to MBike
      </h1>

      <p className="text-slate-400">
        ReactJS + Vite + Tailwind CSS + shadcn/ui
      </p>

      <div className="flex gap-3">
        <Button>Khám phá sản phẩm</Button>
        <Button variant="outline">Tìm hiểu thêm</Button>
      </div>
    </div>
  )
}

export default App
