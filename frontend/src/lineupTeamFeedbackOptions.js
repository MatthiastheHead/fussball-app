export const teamFeedbackOptions=[
 {rating:5,emoji:'👍👍',label:'Super zufrieden!',color:'#49c17e'},
 {rating:4,emoji:'👍',label:'Zufrieden',color:'#9bd779'},
 {rating:3,emoji:'😐',label:'Geht so',color:'#f4c864'},
 {rating:2,emoji:'👎',label:'Nicht zufrieden',color:'#f5a46d'},
 {rating:1,emoji:'👎👎',label:'Überhaupt nicht zufrieden',color:'#ef8796'}
];
export const commentRequired=rating=>Number.isInteger(rating)&&rating>=1&&rating<=3;
export const feedbackValid=(rating,comment)=>Number.isInteger(rating)&&rating>=1&&rating<=5&&(!commentRequired(rating)||typeof comment==='string'&&comment.trim().length>0);
