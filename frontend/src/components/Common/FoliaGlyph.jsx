// Modified by the Folia project, 2026-12-31. See CHANGES.
import React from 'react'
import {BookOpen,FileText,Search,History,Settings,HelpCircle,Download,Pencil,Palette} from 'lucide-react'
export default function FoliaGlyph({name}){
 const Icon=({book:BookOpen,description:FileText,history:History,settings:Settings,help:HelpCircle,download:Download,edit:Pencil,search:Search,palette:Palette})[name]||FileText
 return <Icon aria-hidden="true" size={name==='book'?22:17}/>
}
