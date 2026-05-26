import { useState } from 'react';
import { resumeAPI } from '../api';
import { getScoreColor } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { HiOutlineUpload, HiOutlineDocumentText, HiOutlineChartBar } from 'react-icons/hi';

export default function ResumePage() {
  const [analysis, setAnalysis] = useState(null);
  const [gapAnalysis, setGapAnalysis] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loadingGap, setLoadingGap] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const handleUpload = async (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['pdf','docx'].includes(ext)) return toast.error('Only PDF/DOCX allowed');
    if (file.size > 5*1024*1024) return toast.error('Max 5MB');
    setUploading(true);
    try {
      const fd = new FormData(); fd.append('resume', file);
      const res = await resumeAPI.upload(fd);
      setAnalysis(res.data.data.analysis); toast.success('Resume analyzed!');
      // Auto-run gap analysis
      setLoadingGap(true);
      const gapRes = await resumeAPI.getSkillGap(res.data.data.analysis.skills.technical);
      setGapAnalysis(gapRes.data.data.analysis);
    } catch(e) { toast.error(e.response?.data?.message||'Upload failed'); }
    finally { setUploading(false); setLoadingGap(false); }
  };

  const handleDrop = (e) => { e.preventDefault(); setDragActive(false); handleUpload(e.dataTransfer.files[0]); };

  return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-display font-bold text-white mb-2">Resume Analyzer</h1>
        <p className="text-surface-400 mb-8">Upload your resume for instant skill analysis and gap identification</p>

        {/* Upload zone */}
        <div
          className={`glass-card p-12 text-center border-2 border-dashed transition-colors cursor-pointer mb-8 ${dragActive?'border-primary-500 bg-primary-500/5':'border-surface-600 hover:border-surface-500'}`}
          onDragOver={e=>{e.preventDefault();setDragActive(true);}} onDragLeave={()=>setDragActive(false)} onDrop={handleDrop}
          onClick={()=>document.getElementById('resume-input').click()}
        >
          {uploading ? <LoadingSpinner text="Analyzing resume..."/> : (
            <>
              <HiOutlineUpload className="text-4xl text-surface-500 mx-auto mb-3"/>
              <p className="text-surface-300 font-medium">Drop your resume here or click to upload</p>
              <p className="text-surface-500 text-sm mt-1">PDF or DOCX, max 5MB</p>
            </>
          )}
          <input id="resume-input" type="file" accept=".pdf,.docx" className="hidden" onChange={e=>handleUpload(e.target.files[0])}/>
        </div>

        {/* Analysis Results */}
        {analysis && (
          <div className="space-y-6 animate-slide-up">
            <div className="glass-card p-6">
              <div className="flex items-center gap-3 mb-4">
                <HiOutlineDocumentText className="text-2xl text-primary-400"/>
                <div><h2 className="text-lg font-display font-semibold text-white">{analysis.fileName}</h2><p className="text-xs text-surface-400">{analysis.wordCount} words · {analysis.skills.count} skills found</p></div>
              </div>
              <div className="grid grid-cols-5 gap-2 mb-4">
                {Object.entries(analysis.sections).map(([k,v])=>(
                  <div key={k} className={`text-center p-2 rounded-lg ${v?'bg-emerald-500/10 text-emerald-400':'bg-surface-800 text-surface-500'}`}>
                    <p className="text-xs">{v?'✓':'✗'}</p><p className="text-xs mt-0.5">{k.replace('has','')}</p>
                  </div>
                ))}
              </div>
              <h3 className="font-semibold text-white mb-2">Skills Found</h3>
              <div className="flex flex-wrap gap-2">{analysis.skills.technical.map(s=><span key={s} className="badge-primary">{s}</span>)}</div>
            </div>

            {/* Gap Analysis */}
            {loadingGap ? <LoadingSpinner text="Running gap analysis..."/> : gapAnalysis && (
              <div className="glass-card p-6">
                <div className="flex items-center gap-3 mb-4"><HiOutlineChartBar className="text-2xl text-amber-400"/><h2 className="text-lg font-display font-semibold text-white">Skill Gap Analysis</h2></div>
                {gapAnalysis.gaps?.length>0 && <div className="mb-4"><p className="text-sm font-medium text-amber-400 mb-2">Weak Areas</p><div className="flex flex-wrap gap-2">{gapAnalysis.gaps.map(g=><span key={g} className="badge-warning">{g}</span>)}</div></div>}
                {gapAnalysis.strengths?.length>0 && <div className="mb-4"><p className="text-sm font-medium text-emerald-400 mb-2">Strengths</p><div className="flex flex-wrap gap-2">{gapAnalysis.strengths.map(s=><span key={s} className="badge-success">{s}</span>)}</div></div>}
                {gapAnalysis.recommendations?.length>0 && <div><p className="text-sm font-medium text-surface-300 mb-2">Recommendations</p><ul className="space-y-1">{gapAnalysis.recommendations.map((r,i)=><li key={i} className="text-sm text-surface-400 flex gap-2"><span className="text-primary-400">→</span>{r}</li>)}</ul></div>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
