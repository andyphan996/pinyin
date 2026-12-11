import { Link } from 'react-router-dom'

export default function EmptyState({ message = 'Bạn chưa có từ vựng nào.' }: { message?: string }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-10 text-center">
      <div className="font-han text-5xl text-slate-300">空</div>
      <p className="text-slate-600">{message}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to="/nhap" className="btn-primary">Nhập từ file / Google Sheets</Link>
        <Link to="/tu-vung" className="btn-secondary">Thêm từng từ</Link>
      </div>
    </div>
  )
}
