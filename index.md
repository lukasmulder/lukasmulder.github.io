---
layout: home
---

# Lukas Mulder 
<img src="/assets/head.jpg" alt="Lukas Mulder" style="float:right;width:200px;height:200px;">

I am a PhD student under the supervision of [Jana Wagemaker](https://janawagemaker.github.io/) at the department of software science at the Radboud University. My research interests include formal methods in computer science. At the moment I'm working on Kleene algebra with hypotheses.  
My master's thesis has been in foundational computer science and category theory under the supervision of [Paige North](https://paigenorth.github.io/). The thesis concerns itself with the functorial nature of the enrichment of the category of algebras in the category of coalgebras as displayed in [Coinductive control of inductive datatypes](https://arxiv.org/abs/2303.16793).

## Writings

*   Functoriality of Enriched Data Types (2025), joint with [Paige North](https://paigenorth.github.io/) and [Maximilien Peroux](https://www.maximilienperoux.com/). \[[arXiv](https://arxiv.org/abs/2505.06059)\]
*   The Functorial Nature of Enriched Data Types (2024), Master's Thesis under supervision of [Paige North](https://paigenorth.github.io/). \[[pdf](files/The_Functorial_Nature_of_Enriched_Data_Types.pdf)\]
*   Measuring Data Types (2024), joint with [Paige North](https://paigenorth.github.io/) and [Maximilien Peroux](https://www.maximilienperoux.com/). \[[arXiv](https://arxiv.org/abs/2405.14678)\]
*   Classifying Vector Bundles (2020), Bachelor's Thesis under supervision of [Jack Davies](https://www.jmdavies.org/home). \[[pdf](files/Classifying_Vector_Bundles.pdf)\]

## Contact

[lukas.mulder@ru.nl](mailto:lukas.mulder@ru.nl)


## Posts
<ul class="posts">
  {% for post in site.posts %}
    <li>
      <a href="{{ post.url | relative_url }}">{{ post.title }}</a>
      <span>— {{ post.date | date: "%B %-d, %Y" }}</span>
    </li>
  {% endfor %}
</ul>