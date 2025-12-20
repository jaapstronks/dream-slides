# Small improvements and fixes

These should all be straightforward. Move them to ## Done at the bottom if they are done.

- make the slides list collapse (to a go out of the way or just show numbers) and expand like a side drawer to have more screen real estate in edit mode.
- The Q&A functionality should be optional. There should be a settings menu for a presentation that shows settings in a modal.

## Done

- when you open the follow-along view in the alternative language you will see 'Translating… (refresh to check if done)'. you shouldn't have to manually refresh, it should auto-refresh when done.
- when you are cycling through slides and get to the last one, hitting the right arrow key should not have the effect of re-loading the slide. It should instead just show a subtle message indicating you have reached the end of the presentation.
- when picking a new slide, 'Standaard' should be renamed as 'Thema-specifiek'. 'Titel' should be listed first. Create a category called 'Media' and list imag + tekst, afbeelding, Videodia and Partner split there. Kern is Titel, Sectie, Inhoud, Citaat.
- When picking a background image on the title slide, the three image buttons are a little verbose, and don't fit on 1 line. Make it 'Kies' instead of 'Kies uit beelbank...' and 'Upload' instead of 'Upload eigen afbeelding'.
- the 'Subtitel' of a 'Lijstje' slide should have the same color as the Title above it.
- the dropdown for the 'Achtergrond' selector for a background color does not look like a dropdown. It should not be as white as an input field and probably also have a downward facing arrow on the right side - use conventions for dropdown selector UI design to make things like this better.
- the follow along view shows the first slide even when the presentation is not active. It should show 'presentation is not active' but it could show this on top of a muted version of the first slide or something.
- better keyboard control. When using up/down arrows to select slides in the slide list, you should also be able to select the + button in betweek slides, and hit enter to activate it (instead of having to point and click it)
- The 'uitloggen' button should be further down if there is room and be a little bit muted to not be so inviting. It should be there if you need it but that will be rare. The button should have a certain class that gives it that look.
- the 'img + tekst' slide shows the Dutch and English alt text input fields on both language versions. It should only show the input field for the Dutch alt text on the Dutch slide and the English alt text input field on the English version of the slide.
- In the 'slide invoegen' modal, it says 'Invoegen tussen slide 1 en 2' or some other position. Allow the user to override it there by inserting it after slide number X. If the number is higher than there are slides, add it at the end. Also add a button to let the user choose to directly add it at the end.
